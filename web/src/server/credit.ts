import "server-only";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { can } from "@/domain/permissions";
import { formatMoney, type Cents } from "@/domain/money";
import { applyMove, checkPayment, oldestOpenCharge, validateCreditLimit, type CreditMoveType } from "@/domain/credit";
import { paymentDetail } from "@/domain/payments";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { lockOpenSession, openSessionOf } from "./cash";
import { BizError } from "./errors";

const c = schema.customers;
const cm = schema.customerCreditMoves;

/**
 * Bloquea la fila del cliente (FOR UPDATE) hasta el fin de la transacción. Todo cambio del saldo pasa por aquí:
 * dos cajas que fían o abonan al mismo cliente a la vez se turnan, y el cupo no se puede pasar por carrera.
 */
export async function lockCustomer(tx: Tx, customerId: number) {
  const [row] = await tx.select().from(c).where(eq(c.id, customerId)).for("update");
  if (!row) throw new BizError("not_found", "Cliente no encontrado.");
  return row;
}

export interface CreditMoveInput {
  customerId: number;
  type: CreditMoveType;
  amount: Cents;
  userId: number;
  saleId?: number | null;
  returnId?: number | null;
  methodId?: number | null;
  channel?: string | null;
  reference?: string | null;
  cashSessionId?: number | null;
  note?: string | null;
}

/**
 * Asienta un movimiento en el libro del fiado y actualiza el saldo cacheado, en la transacción del llamador.
 * El cliente debe estar bloqueado con `lockCustomer` (se vuelve a leer bloqueado por seguridad).
 */
export async function postCreditMove(tx: Tx, m: CreditMoveInput) {
  const cur = await lockCustomer(tx, m.customerId);
  const after = applyMove(cur.creditBalance, m.type, m.amount);
  if (after === null) throw new BizError("credit_negative", "El saldo del cliente no puede quedar negativo.");
  const [row] = await tx
    .insert(cm)
    .values({
      customerId: m.customerId, type: m.type, amount: m.amount, balanceAfter: after, saleId: m.saleId ?? null, returnId: m.returnId ?? null,
      methodId: m.methodId ?? null, channel: m.channel ?? null, reference: m.reference ?? null, cashSessionId: m.cashSessionId ?? null,
      note: m.note ?? null, userId: m.userId,
    })
    .returning();
  await tx.update(c).set({ creditBalance: after }).where(eq(c.id, m.customerId));
  return { move: row, before: cur.creditBalance, after };
}

export interface CreditTermsInput {
  enabled: boolean;
  limit: Cents;
}

/**
 * Activa/desactiva el fiado y fija el cupo (solo `credit.manage`). Se llama dentro de la transacción de crear
 * o editar el cliente. Bajar el cupo por debajo de lo que debe se permite (no podrá fiar más hasta abonar).
 * Devuelve si cambió algo.
 */
export async function applyCreditTerms(tx: Tx, user: SessionUser, customerId: number, input: CreditTermsInput): Promise<boolean> {
  const cur = await lockCustomer(tx, customerId);
  const enabled = input.enabled === true;
  const limit = enabled ? input.limit : cur.creditLimit; // al desactivar se conserva el último cupo
  if (enabled === cur.creditEnabled && limit === cur.creditLimit) return false;
  if (!can(user.role, "credit.manage")) throw new BizError("forbidden", "Solo el administrador cambia el fiado y el cupo de un cliente.");
  const err = validateCreditLimit(enabled, limit);
  if (err) throw new BizError("invalid", err, { fields: { creditLimit: err } });
  await tx.update(c).set({ creditEnabled: enabled, creditLimit: limit }).where(eq(c.id, customerId));
  const summary = !enabled
    ? `Desactivó el fiado de ${cur.name}${cur.creditBalance > 0 ? ` (sigue debiendo ${formatMoney(cur.creditBalance)})` : ""}`
    : !cur.creditEnabled
      ? `Activó el fiado de ${cur.name} con cupo de ${formatMoney(limit)}`
      : `Cambió el cupo de fiado de ${cur.name}: ${formatMoney(cur.creditLimit)} → ${formatMoney(limit)}`;
  await audit(tx, user, "credit_terms", "client", customerId, summary, {
    before: { enabled: cur.creditEnabled, limit: cur.creditLimit }, after: { enabled, limit }, balance: cur.creditBalance,
  });
  return true;
}

export interface CreditPaymentInput {
  customerId: number;
  amount: Cents;
  methodId: number;
  channel?: string | null;
  reference?: string | null;
}

/**
 * Abono de fiado. En efectivo entra a la caja del turno abierto de quien lo registra (exige turno abierto).
 * Con datáfono o transferencia no toca el cajón; si quien lo registra tiene turno abierto, queda en su reporte.
 */
export async function registerCreditPayment(user: SessionUser, input: CreditPaymentInput) {
  if (!can(user.role, "credit.collect")) throw new BizError("forbidden", "No tienes permiso para registrar abonos.");
  if (!Number.isInteger(input.customerId) || input.customerId <= 0) throw new BizError("not_found", "Cliente no encontrado.");
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) throw new BizError("invalid", "Escribe cuánto abona.");
  return db.transaction(async (tx) => {
    const [method] = await tx.select().from(schema.paymentMethods).where(eq(schema.paymentMethods.id, input.methodId));
    if (!method || !method.active) throw new BizError("invalid", "Elige con qué paga el abono.");
    const d = paymentDetail(method, input.channel, input.reference);
    if (!d.ok) throw new BizError("invalid_payment", d.message);

    // Orden de bloqueo igual al del cobro: primero el turno, luego el cliente
    const session = await openSessionOf(user.id, tx);
    if (method.kind === "cash" && !session) throw new BizError("no_cash", "Abre tu caja para recibir abonos en efectivo.");
    if (session) await lockOpenSession(tx, session.id);

    const cur = await lockCustomer(tx, input.customerId);
    const chk = checkPayment(cur.creditBalance, input.amount);
    if (!chk.ok) throw new BizError(chk.code, chk.message);

    const how = `${method.name}${d.channel ? ` · ${d.channel}` : ""}`;
    const { move, after } = await postCreditMove(tx, {
      customerId: cur.id, type: "payment", amount: input.amount, userId: user.id, methodId: method.id,
      channel: d.channel, reference: d.reference, cashSessionId: session?.id ?? null,
    });
    if (method.kind === "cash") {
      await tx.insert(schema.cashMoves).values({
        sessionId: session!.id, type: "credit_payment", amount: input.amount, userId: user.id, note: `Abono de fiado de ${cur.name}`,
      });
    }
    await audit(tx, user, "credit_payment", "client", cur.id,
      `Abono de fiado de ${cur.name} por ${formatMoney(input.amount)} en ${how} (queda debiendo ${formatMoney(after)})`,
      { moveId: move.id, amount: input.amount, methodId: method.id, channel: d.channel, reference: d.reference, before: cur.creditBalance, after, sessionId: session?.id ?? null });
    return { moveId: move.id, balance: after, name: cur.name };
  });
}

/** Cuenta del fiado del cliente: saldo, cupo y movimientos (más recientes primero) con quién los registró. */
export async function creditAccount(customerId: number, limit = 200) {
  const moves = await db
    .select({
      id: cm.id, type: cm.type, amount: cm.amount, balanceAfter: cm.balanceAfter, saleId: cm.saleId, returnId: cm.returnId,
      channel: cm.channel, reference: cm.reference, note: cm.note, createdAt: cm.createdAt, by: schema.users.name, method: schema.paymentMethods.name,
    })
    .from(cm)
    .innerJoin(schema.users, eq(schema.users.id, cm.userId))
    .leftJoin(schema.paymentMethods, eq(schema.paymentMethods.id, cm.methodId))
    .where(eq(cm.customerId, customerId))
    .orderBy(desc(cm.id))
    .limit(limit);
  return moves;
}

/** Clientes que deben, ordenados por saldo, con la fecha de su deuda más vieja sin pagar. */
export async function listReceivables() {
  const debtors = await db
    .select({ id: c.id, name: c.name, phone: c.phone, docId: c.docId, active: c.active, balance: c.creditBalance, limit: c.creditLimit, enabled: c.creditEnabled })
    .from(c)
    .where(gt(c.creditBalance, 0))
    .orderBy(desc(c.creditBalance), c.name);
  if (debtors.length === 0) return [];
  const moves = await db
    .select({ customerId: cm.customerId, type: cm.type, amount: cm.amount, saleId: cm.saleId, createdAt: cm.createdAt })
    .from(cm)
    .where(inArray(cm.customerId, debtors.map((d) => d.id)));
  const by = new Map<number, typeof moves>();
  for (const m of moves) by.set(m.customerId, [...(by.get(m.customerId) ?? []), m]);
  return debtors.map((d) => ({ ...d, oldest: oldestOpenCharge(by.get(d.id) ?? []) }));
}
export type Receivable = Awaited<ReturnType<typeof listReceivables>>[number];

/** Total por cobrar y cuántos clientes deben (tarjeta del Inicio). */
export async function receivablesSummary(tx: Tx | typeof db = db) {
  const [r] = await tx
    .select({ total: sql<number>`coalesce(sum(${c.creditBalance}), 0)`.mapWith(Number), count: sql<number>`count(*)`.mapWith(Number) })
    .from(c)
    .where(and(gt(c.creditBalance, 0)));
  return { total: r?.total ?? 0, count: r?.count ?? 0 };
}
