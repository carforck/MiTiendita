import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { priceCart } from "@/domain/pricing";
import { paymentDetail, settleSale, type PaymentInput } from "@/domain/payments";
import { checkCredit, creditErrorMessage, creditRelief } from "@/domain/credit";
import { findShortages } from "@/domain/stock";
import { QUICK_MSG, validateQuickLine, type QuickLine } from "@/domain/quick-sale";
import { computeReturn, validReason } from "@/domain/returns";
import { can } from "@/domain/permissions";
import { formatMoney, type Cents } from "@/domain/money";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { lockOpenSession, openSessionOf } from "./cash";
import { BizError, isUniqueViolation } from "./errors";
import { moveStock } from "./stock";
import { lockCustomer, postCreditMove } from "./credit";

export interface CheckoutInput {
  checkoutId: string; // uuid generado por el POS al iniciar el carrito
  items: { productId: number; quantity: number; discount?: Cents }[];
  /** Venta rápida por monto: líneas sin producto (no mueven stock ni kardex). */
  quickItems?: { description?: string; amount: Cents; quantity?: number; categoryId?: number | null }[];
  orderDiscount?: Cents;
  payments: PaymentInput[];
  customerId?: number | null;
  /** Parte del total que queda fiada al cliente (exige cliente con fiado activo y cupo). El resto va en `payments`. */
  credit?: Cents;
}
export interface CheckoutResult {
  saleId: number;
  total: Cents;
  change: Cents;
  replayed: boolean;
}

const PRICING_MSG: Record<string, string> = {
  empty_cart: "El carrito está vacío.",
  invalid_quantity: "Hay una cantidad no válida.",
  invalid_discount: "El descuento no es válido.",
  total_cero: "El total de la venta es cero.",
  total_excede: "El total supera el máximo permitido.",
};

async function replay(tx: Tx | typeof db, checkoutId: string, user: SessionUser): Promise<CheckoutResult | null> {
  const [s] = await tx.select().from(schema.sales).where(eq(schema.sales.checkoutId, checkoutId));
  if (!s) return null;
  if (s.userId !== user.id) throw new BizError("forbidden", "Este cobro pertenece a otro usuario."); // R16
  return { saleId: s.id, total: s.total, change: s.change, replayed: true };
}

/** Datos que solo pone el servidor (nunca vienen del cliente). */
export interface CheckoutOptions {
  /** Administrador que autorizó con su PIN fiar por encima del cupo. */
  creditOverrideBy?: { id: number; name: string };
}

export async function checkout(user: SessionUser, input: CheckoutInput, opts: CheckoutOptions = {}): Promise<CheckoutResult> {
  if (!/^[0-9a-f-]{36}$/i.test(input.checkoutId)) throw new BizError("invalid", "Identificador de cobro inválido.");
  const hasDiscount = (input.orderDiscount ?? 0) > 0 || input.items.some((i) => (i.discount ?? 0) > 0);
  if (hasDiscount && !can(user.role, "sale.discount")) throw new BizError("forbidden", "No tienes permiso para aplicar descuentos.");
  const credit = input.credit ?? 0;
  if (!Number.isSafeInteger(credit) || credit < 0) throw new BizError("invalid_credit", "El monto a fiar no es válido.");
  if (credit > 0 && !can(user.role, "credit.sell")) throw new BizError("forbidden", "No tienes permiso para vender a fiado.");
  if (credit > 0 && !input.customerId) throw new BizError("credit_no_customer", "Para fiar, elige primero el cliente.");
  if (!Array.isArray(input.items) || (input.quickItems !== undefined && !Array.isArray(input.quickItems))) throw new BizError("invalid", "Carrito no válido.");
  if ((input.quickItems?.length ?? 0) > 50) throw new BizError("invalid", "Demasiadas líneas de venta rápida.");
  const quick: QuickLine[] = (input.quickItems ?? []).map((q) => {
    const v = validateQuickLine(q);
    if (!v.ok) throw new BizError("invalid_quick", QUICK_MSG[v.error]);
    return v.line;
  });

  try {
    return await db.transaction(async (tx) => {
      const prev = await replay(tx, input.checkoutId, user);
      if (prev) return prev;

      const session = await openSessionOf(user.id, tx);
      if (!session) throw new BizError("no_cash", "Abre la caja antes de cobrar.");
      await lockOpenSession(tx, session.id);

      const ids = [...new Set(input.items.map((i) => i.productId))].sort((a, b) => a - b);
      if (ids.length === 0 && quick.length === 0) throw new BizError("empty_cart", PRICING_MSG.empty_cart);
      const catIds = [...new Set(quick.map((q) => q.categoryId).filter((c): c is number => c !== null))];
      if (catIds.length) {
        const cats = await tx.select({ id: schema.categories.id }).from(schema.categories).where(inArray(schema.categories.id, catIds));
        if (cats.length !== catIds.length) throw new BizError("invalid_quick", QUICK_MSG.categoria);
      }
      // Bloqueo en orden de id para evitar interbloqueos entre cajas
      const prods = ids.length ? await tx.select().from(schema.products).where(inArray(schema.products.id, ids)).orderBy(asc(schema.products.id)).for("update") : [];
      const byId = new Map(prods.map((p) => [p.id, p]));
      for (const id of ids) {
        const p = byId.get(id);
        if (!p || !p.active) throw new BizError("product_unavailable", "Un producto del carrito ya no está disponible.");
      }

      // R02: precios y costos leídos del servidor, nunca del cliente
      // Venta rápida: sin costo ni IVA conocidos (el monto lo digita el cajero)
      const priced = priceCart(
        [
          ...input.items.map((i) => {
            const p = byId.get(i.productId)!;
            return { productId: p.id, name: p.name, quantity: i.quantity, unitPrice: p.price, unitCost: p.cost, taxRate: p.taxRate, discount: i.discount ?? 0 };
          }),
          ...quick.map((q) => ({ productId: null, name: q.name, quantity: q.quantity, unitPrice: q.amount, unitCost: 0, taxRate: 0, categoryId: q.categoryId })),
        ],
        input.orderDiscount ?? 0,
      );
      if (!priced.ok) throw new BizError(priced.error, PRICING_MSG[priced.error]);
      const cart = priced.cart;

      const short = findShortages(cart.lines, new Map(prods.map((p) => [p.id, p.stock])));
      if (short.length) {
        throw new BizError("stock", `Stock insuficiente: ${short.map((s) => `${s.name} (hay ${s.available})`).join(", ")}.`, { shortages: short });
      }

      const methods = await tx.select().from(schema.paymentMethods);
      const settled = settleSale(cart.total, credit, input.payments ?? [], methods);
      if (!settled.ok) {
        const e = settled.error;
        const msg =
          e.code === "faltante" ? `Falta ${formatMoney(e.missing)} para completar el pago.`
          : e.code === "credit_excede" ? "Lo fiado no puede pasar del total de la venta."
          : e.code === "credit_sin_pagos" ? "Si todo queda fiado, no registres pagos."
          : e.code === "exceso_sin_efectivo" ? "Solo el efectivo puede superar el total (vuelto)."
          : e.code === "vuelto_excede_efectivo" ? "El vuelto no puede ser mayor que el efectivo recibido."
          : e.code === "sin_metodos" ? "No hay métodos de pago activos."
          : "Hay un pago no válido.";
        throw new BizError(e.code, msg, e.code === "faltante" ? { missing: e.missing } : undefined);
      }

      let customerName = "Consumidor final";
      let creditOverride: { by: { id: number; name: string }; limit: number; balanceBefore: number } | null = null;
      if (input.customerId) {
        // Con fiado, la fila del cliente queda bloqueada hasta el final: el cupo no se pasa por dos cobros simultáneos
        const q = tx.select().from(schema.customers).where(eq(schema.customers.id, input.customerId));
        const [c] = credit > 0 ? await q.for("update") : await q;
        if (!c) throw new BizError("invalid", "Cliente no encontrado.");
        customerName = c.name;
        if (credit > 0) {
          if (!c.active) throw new BizError("credit_disabled", `${c.name} está inactivo: no se le puede fiar.`);
          const chk = checkCredit({ enabled: c.creditEnabled, limit: c.creditLimit, balance: c.creditBalance }, credit);
          if (!chk.ok) {
            // Solo el cupo se puede pasar, y solo con la autorización (PIN) de un administrador
            if (chk.error.code === "credit_limit" && opts.creditOverrideBy) {
              creditOverride = { by: opts.creditOverrideBy, limit: c.creditLimit, balanceBefore: c.creditBalance };
            } else {
              throw new BizError(chk.error.code, creditErrorMessage(chk.error, c.name), chk.error.code === "credit_limit" ? { ...chk.error, canOverride: true } : undefined);
            }
          }
        }
      }

      const [sale] = await tx
        .insert(schema.sales)
        .values({
          checkoutId: input.checkoutId,
          userId: user.id,
          customerId: input.customerId || null,
          customerName,
          cashSessionId: session.id,
          subtotal: cart.subtotal,
          discount: cart.discount,
          tax: cart.tax,
          total: cart.total,
          cost: cart.cost,
          change: settled.change,
          creditAmount: credit,
        })
        .returning();

      await tx.insert(schema.saleLines).values(
        cart.lines.map((l) => ({
          saleId: sale.id, productId: l.productId, categoryId: l.productId === null ? l.categoryId : null, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice,
          unitCost: l.unitCost, taxRate: l.taxRate, discount: l.discount, net: l.net, tax: l.tax,
        })),
      );
      const details = settled.payments.map((p) => {
        const m = methods.find((x) => x.id === p.methodId)!;
        const src = input.payments.find((x) => x.methodId === p.methodId);
        const d = paymentDetail(m, src?.channel, src?.reference);
        if (!d.ok) throw new BizError("invalid_payment", d.message);
        return d;
      });
      if (settled.payments.length) {
        await tx.insert(schema.salePayments).values(settled.payments.map((p, i) => ({
          saleId: sale.id, methodId: p.methodId, tendered: p.tendered, applied: p.applied, channel: details[i].channel, reference: details[i].reference,
        })));
      }
      let creditAfter: number | null = null;
      if (credit > 0) {
        const r = await postCreditMove(tx, { customerId: input.customerId!, type: "sale", amount: credit, userId: user.id, saleId: sale.id, cashSessionId: session.id });
        creditAfter = r.after;
      }
      for (const l of cart.lines) {
        if (l.productId === null) continue; // venta rápida: no hay inventario que mover
        await moveStock(tx, { productId: l.productId, delta: -l.quantity, type: "sale", userId: user.id, refType: "sale", refId: sale.id });
      }
      if (settled.cashApplied > 0) {
        await tx.insert(schema.cashMoves).values({ sessionId: session.id, type: "sale", amount: settled.cashApplied, saleId: sale.id, userId: user.id });
      }
      const quickLines = cart.lines.filter((l) => l.productId === null);
      const quickNote = quickLines.length ? ` · venta rápida: ${quickLines.map((l) => `${l.quantity > 1 ? `${l.quantity} × ` : ""}${l.name} ${formatMoney(l.net)}`).join(", ")}` : "";
      const creditNote = credit > 0 ? ` · fiado ${formatMoney(credit)} a ${customerName} (queda debiendo ${formatMoney(creditAfter!)})${creditOverride ? `; sobre el cupo de ${formatMoney(creditOverride.limit)}, autorizó ${creditOverride.by.name}` : ""}` : "";
      await audit(tx, user, "create", "sale", sale.id, `Venta #${sale.id} por ${formatMoney(cart.total)}${creditNote}${quickNote}`, {
        total: cart.total, discount: cart.discount, payments: settled.payments, change: settled.change,
        ...(credit > 0 ? { credit, customerId: input.customerId, creditBalanceAfter: creditAfter } : {}),
        ...(creditOverride ? { creditOverride } : {}),
        ...(quickLines.length ? { quick: quickLines.map((l) => ({ name: l.name, quantity: l.quantity, unitPrice: l.unitPrice, net: l.net, categoryId: l.categoryId })) } : {}),
      });
      return { saleId: sale.id, total: cart.total, change: settled.change, replayed: false };
    });
  } catch (e) {
    // Doble clic / segunda pestaña: otro envío ganó la carrera en el UNIQUE(checkout_id)
    if (isUniqueViolation(e)) {
      const prev = await replay(db, input.checkoutId, user);
      if (prev) return prev;
    }
    throw e;
  }
}

/** Anulación (solo admin): reemplaza el borrado físico del legado. Repone stock y saca el efectivo de caja. */
export async function voidSale(user: SessionUser, saleId: number, reason: string) {
  if (!can(user.role, "sale.void")) throw new BizError("forbidden", "No tienes permiso para anular ventas.");
  if (!validReason(reason)) throw new BizError("invalid", "El motivo debe tener entre 10 y 255 caracteres.");
  return db.transaction(async (tx) => {
    const [sale] = await tx.select().from(schema.sales).where(eq(schema.sales.id, saleId)).for("update");
    if (!sale) throw new BizError("not_found", "Venta no encontrada.");
    if (sale.status === "voided") return { already: true };
    const lines = await tx.select().from(schema.saleLines).where(eq(schema.saleLines.saleId, saleId));
    if (lines.some((l) => l.returnedQty > 0)) throw new BizError("has_returns", "La venta tiene devoluciones; no se puede anular.");

    const pays = await tx
      .select({ applied: schema.salePayments.applied, kind: schema.paymentMethods.kind })
      .from(schema.salePayments)
      .innerJoin(schema.paymentMethods, eq(schema.paymentMethods.id, schema.salePayments.methodId))
      .where(eq(schema.salePayments.saleId, saleId));
    let cash = pays.filter((p) => p.kind === "cash").reduce((s, p) => s + p.applied, 0);
    const hasCredit = sale.creditAmount > 0 && sale.customerId !== null;
    // Turno donde sale el efectivo: el original si sigue abierto; si no, el del que anula.
    // Se bloquea ANTES que el cliente (mismo orden que el cobro) para no cruzar bloqueos.
    let sessionId: number | null = null;
    if (cash > 0 || hasCredit) {
      if (sale.cashSessionId) {
        const [orig] = await tx.select().from(schema.cashSessions).where(eq(schema.cashSessions.id, sale.cashSessionId));
        if (orig && !orig.closedAt) sessionId = orig.id;
      }
      sessionId ??= (await openSessionOf(user.id, tx))?.id ?? null;
      if (sessionId) await lockOpenSession(tx, sessionId);
    }
    // Fiado: se rebaja del saldo lo que el cliente aún deba; si ya lo había abonado, ese dinero se le devuelve en efectivo
    let relief = { toCredit: 0, toRefund: 0 };
    if (hasCredit) {
      const cust = await lockCustomer(tx, sale.customerId!);
      relief = creditRelief(sale.creditAmount, sale.creditAmount, cust.creditBalance);
      cash += relief.toRefund;
    }
    if (cash > 0) {
      if (!sessionId) throw new BizError("no_cash", "La caja de esa venta ya cerró: abre tu caja para registrar la salida de efectivo.");
      await tx.insert(schema.cashMoves).values({ sessionId, type: "void", amount: cash, saleId, userId: user.id, note: reason.trim() });
    }
    let creditAfter: number | null = null;
    if (relief.toCredit > 0) {
      const r = await postCreditMove(tx, { customerId: sale.customerId!, type: "void", amount: relief.toCredit, userId: user.id, saleId, note: reason.trim() });
      creditAfter = r.after;
    }
    for (const l of lines) {
      if (l.productId === null) continue; // venta rápida: no devuelve nada al inventario
      await moveStock(tx, { productId: l.productId, delta: l.quantity, type: "sale_void", userId: user.id, refType: "sale", refId: saleId, reason: reason.trim() });
    }
    await tx.update(schema.sales).set({ status: "voided", voidedAt: new Date(), voidedBy: user.id, voidReason: reason.trim() }).where(eq(schema.sales.id, saleId));
    const creditNote = sale.creditAmount > 0
      ? ` · fiado: rebajó ${formatMoney(relief.toCredit)} del saldo de ${sale.customerName}${creditAfter !== null ? ` (queda ${formatMoney(creditAfter)})` : ""}${relief.toRefund > 0 ? `, devolvió ${formatMoney(relief.toRefund)} ya abonados` : ""}`
      : "";
    await audit(tx, user, "void", "sale", saleId, `Anuló venta #${saleId} (${formatMoney(sale.total)}): ${reason.trim()}${creditNote}`,
      sale.creditAmount > 0 ? { credit: sale.creditAmount, creditRelief: relief, creditBalanceAfter: creditAfter } : undefined);
    return { already: false };
  });
}

export interface ReturnInput {
  token: string;
  saleId: number;
  items: { lineId: number; quantity: number }[];
  reason: string;
  refundMethodId: number;
}

export async function createReturn(user: SessionUser, input: ReturnInput) {
  if (!can(user.role, "return.create")) throw new BizError("forbidden", "No tienes permiso para registrar devoluciones.");
  if (!validReason(input.reason)) throw new BizError("invalid", "El motivo debe tener entre 10 y 255 caracteres.");
  try {
    return await db.transaction(async (tx) => {
      const [dup] = await tx.select().from(schema.saleReturns).where(eq(schema.saleReturns.token, input.token));
      if (dup) return { returnId: dup.id, total: dup.total, credit: dup.creditAmount, refunded: dup.total - dup.creditAmount, replayed: true };

      const [sale] = await tx.select().from(schema.sales).where(eq(schema.sales.id, input.saleId)).for("update");
      if (!sale) throw new BizError("not_found", "Venta no encontrada.");
      if (sale.status === "voided") throw new BizError("voided", "La venta está anulada.");
      const lines = await tx.select().from(schema.saleLines).where(eq(schema.saleLines.saleId, sale.id));
      const r = computeReturn(
        lines.map((l) => ({ lineId: l.id, productId: l.productId, quantity: l.quantity, net: l.net, returnedQty: l.returnedQty, returnedAmount: l.returnedAmount })),
        input.items,
      );
      if (!r.ok) {
        const m = { empty: "Indica al menos una unidad a devolver.", invalid_quantity: "Cantidad no válida.", exceeds_pending: "No puedes devolver más de lo pendiente.", unknown_line: "Línea no válida." };
        throw new BizError(r.error, m[r.error]);
      }
      const [method] = await tx.select().from(schema.paymentMethods).where(eq(schema.paymentMethods.id, input.refundMethodId));
      if (!method) throw new BizError("invalid", "Método de reembolso no válido.");
      let sessionId: number | null = null;
      if (method.kind === "cash") {
        sessionId = (await openSessionOf(user.id, tx))?.id ?? null;
        if (sessionId) await lockOpenSession(tx, sessionId); // turno antes que cliente, como en el cobro
      }
      // Venta fiada: la devolución rebaja primero lo que el cliente aún debe de esa venta; solo el resto se reembolsa
      let relief = { toCredit: 0, toRefund: r.total };
      if (sale.creditAmount > 0 && sale.customerId) {
        const [prev] = await tx.select({ v: sql<number>`coalesce(sum(${schema.saleReturns.creditAmount}), 0)`.mapWith(Number) })
          .from(schema.saleReturns).where(eq(schema.saleReturns.saleId, sale.id));
        const cust = await lockCustomer(tx, sale.customerId);
        relief = creditRelief(r.total, sale.creditAmount - (prev?.v ?? 0), cust.creditBalance);
      }
      if (method.kind === "cash" && relief.toRefund > 0 && !sessionId) throw new BizError("no_cash", "Abre la caja para reembolsar en efectivo.");
      if (relief.toRefund === 0) sessionId = null; // todo se rebajó del fiado: no sale efectivo
      const [ret] = await tx
        .insert(schema.saleReturns)
        .values({ token: input.token, saleId: sale.id, userId: user.id, reason: input.reason.trim(), total: r.total, creditAmount: relief.toCredit, refundMethodId: method.id, cashSessionId: sessionId })
        .returning();
      for (const it of r.items) {
        const l = lines.find((x) => x.id === it.lineId)!;
        await tx.insert(schema.saleReturnItems).values({ returnId: ret.id, saleLineId: it.lineId, productId: it.productId, quantity: it.quantity, amount: it.amount });
        await tx
          .update(schema.saleLines)
          .set({ returnedQty: l.returnedQty + it.quantity, returnedAmount: l.returnedAmount + it.amount })
          .where(and(eq(schema.saleLines.id, l.id), eq(schema.saleLines.returnedQty, l.returnedQty)));
        if (it.productId !== null) await moveStock(tx, { productId: it.productId, delta: it.quantity, type: "return", userId: user.id, refType: "return", refId: ret.id, reason: input.reason.trim() });
      }
      if (sessionId) await tx.insert(schema.cashMoves).values({ sessionId, type: "refund", amount: relief.toRefund, returnId: ret.id, saleId: sale.id, userId: user.id });
      let creditAfter: number | null = null;
      if (relief.toCredit > 0) {
        const m = await postCreditMove(tx, { customerId: sale.customerId!, type: "return", amount: relief.toCredit, userId: user.id, saleId: sale.id, returnId: ret.id, note: input.reason.trim() });
        creditAfter = m.after;
      }
      const creditNote = relief.toCredit > 0 ? ` (rebajó ${formatMoney(relief.toCredit)} del fiado de ${sale.customerName}, queda ${formatMoney(creditAfter!)}; reembolsado ${formatMoney(relief.toRefund)})` : "";
      await audit(tx, user, "create", "sale_return", ret.id, `Devolución #${ret.id} de venta #${sale.id} por ${formatMoney(r.total)}${creditNote}`, {
        items: r.items, ...(relief.toCredit > 0 ? { creditRelief: relief, creditBalanceAfter: creditAfter } : {}),
      });
      return { returnId: ret.id, total: r.total, credit: relief.toCredit, refunded: relief.toRefund, replayed: false };
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      const [dup] = await db.select().from(schema.saleReturns).where(eq(schema.saleReturns.token, input.token));
      if (dup) return { returnId: dup.id, total: dup.total, credit: dup.creditAmount, refunded: dup.total - dup.creditAmount, replayed: true };
    }
    throw e;
  }
}

export async function adjustStock(user: SessionUser, productId: number, delta: number, reason: string) {
  if (!can(user.role, "stock.adjust")) throw new BizError("forbidden", "No tienes permiso para ajustar inventario.");
  if (!Number.isInteger(delta) || delta === 0) throw new BizError("invalid", "La cantidad debe ser un entero distinto de cero.");
  if (reason.trim().length < 3 || reason.length > 255) throw new BizError("invalid", "Escribe el motivo del ajuste.");
  return db.transaction(async (tx) => {
    const after = await moveStock(tx, { productId, delta, type: delta > 0 ? "adjust_in" : "adjust_out", userId: user.id, reason: reason.trim() });
    await audit(tx, user, "stock_adjustment", "product", productId, `Ajuste ${delta > 0 ? "+" : ""}${delta} (queda ${after}): ${reason.trim()}`);
    return { after };
  });
}
