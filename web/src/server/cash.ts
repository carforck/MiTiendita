import "server-only";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db, schema, type Tx } from "@/db";
import {
  JUSTIFICATION_MIN, JUSTIFY_THRESHOLD, closeDouble, closeText, expectedByPocket, expectedCash, needsJustification,
  parseDenominations, sessionBreakdown, sumDenominations, type DenominationCount,
} from "@/domain/cash";
import { can } from "@/domain/permissions";
import { formatMoney } from "@/domain/money";
import type { Cents } from "@/domain/money";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";

export async function openSessionOf(userId: number, tx: Tx | typeof db = db) {
  const [s] = await tx
    .select()
    .from(schema.cashSessions)
    .where(and(eq(schema.cashSessions.userId, userId), isNull(schema.cashSessions.closedAt)));
  return s ?? null;
}

/**
 * Bloquea la fila del turno hasta el fin de la transacción y confirma que siga abierto.
 * Todo movimiento de efectivo pasa por aquí: así un cierre simultáneo no deja movimientos fuera del arqueo
 * ni dos cierres del mismo turno.
 */
export async function lockOpenSession(tx: Tx, sessionId: number) {
  const [s] = await tx.select().from(schema.cashSessions).where(eq(schema.cashSessions.id, sessionId)).for("update");
  if (!s || s.closedAt) throw new BizError("cash_closed", "Esa caja acaba de cerrarse. Abre la caja de nuevo para continuar.");
  return s;
}

export async function sessionMoves(sessionId: number, tx: Tx | typeof db = db) {
  return tx.select().from(schema.cashMoves).where(eq(schema.cashMoves.sessionId, sessionId)).orderBy(asc(schema.cashMoves.id));
}

/** Abre el turno. `fund` (opcional) es el "fondo aparte" para proveedores que se cuenta por separado. */
export async function openCash(user: SessionUser, opening: Cents, fund: Cents = 0) {
  if (!Number.isInteger(opening) || opening < 0) throw new BizError("invalid", "El fondo inicial no es válido.");
  if (!Number.isInteger(fund) || fund < 0) throw new BizError("invalid", "El fondo aparte no es válido.");
  return db.transaction(async (tx) => {
    if (await openSessionOf(user.id, tx)) throw new BizError("already_open", "Ya tienes una caja abierta.");
    const [s] = await tx.insert(schema.cashSessions).values({ userId: user.id, openingAmount: opening, fundOpening: fund }).returning();
    await tx.insert(schema.cashMoves).values({ sessionId: s.id, type: "opening", amount: opening, userId: user.id });
    if (fund > 0) await tx.insert(schema.cashMoves).values({ sessionId: s.id, type: "opening", amount: fund, pocket: "fund", userId: user.id, note: "Fondo aparte para proveedores" });
    await audit(tx, user, "open", "cash_session", s.id, `Abrió caja #${s.id} con fondo ${opening / 100}${fund > 0 ? ` y fondo aparte ${fund / 100}` : ""}`, fund > 0 ? { opening, fund } : undefined);
    return s;
  });
}

export async function cashInOut(user: SessionUser, type: "cash_in" | "cash_out", amount: Cents, note: string) {
  if (type !== "cash_in" && type !== "cash_out") throw new BizError("invalid", "Tipo de movimiento no válido.");
  if (!Number.isInteger(amount) || amount <= 0) throw new BizError("invalid", "El monto debe ser mayor a cero.");
  if (note.trim().length < 3) throw new BizError("invalid", "Escribe el motivo del movimiento.");
  return db.transaction(async (tx) => {
    const s = await openSessionOf(user.id, tx);
    if (!s) throw new BizError("no_cash", "Abre la caja primero.");
    await lockOpenSession(tx, s.id);
    if (type === "cash_out") {
      const exp = expectedCash(await sessionMoves(s.id, tx));
      if (amount > exp) throw new BizError("insufficient", `No hay suficiente efectivo en el cajón para ese retiro (hay ${formatMoney(exp)}).`);
    }
    await tx.insert(schema.cashMoves).values({ sessionId: s.id, type, amount, note: note.trim(), userId: user.id });
    await audit(tx, user, type, "cash_session", s.id, `${type === "cash_in" ? "Entrada" : "Salida"} de ${amount / 100}: ${note.trim()}`);
  });
}

export interface CloseOptions {
  /** Conteo del cajón por denominación (cierre ciego). Si viene, su suma debe ser igual a `counted`. */
  denominations?: DenominationCount | null;
  /** Obligatoria si la diferencia del cajón o del fondo pasa de JUSTIFY_THRESHOLD. */
  justification?: string | null;
}

/**
 * Cierra el turno con arqueo (cierre ciego: el cajero manda su conteo sin haber visto lo esperado).
 * Si el turno tuvo fondo aparte, `fundCounted` es obligatorio y se cuadra por separado.
 * Si la diferencia pasa del umbral y no hay justificación, NO cierra: deja el intento en auditoría y
 * responde `needs_justification` con la diferencia, para que el cajero la explique sin poder recontar.
 * Compatible con la firma anterior `closeCash(user, counted, notes)`.
 */
export async function closeCash(user: SessionUser, counted: Cents, notes: string, fundCounted?: Cents | null, opts: CloseOptions = {}) {
  if (!Number.isInteger(counted) || counted < 0) throw new BizError("invalid", "El conteo no es válido.");
  let detail: DenominationCount | null = null;
  if (opts.denominations !== undefined && opts.denominations !== null) {
    detail = parseDenominations(opts.denominations);
    if (!detail) throw new BizError("invalid", "El conteo por billetes y monedas no es válido.");
    if (sumDenominations(detail) !== counted) throw new BizError("invalid", "El total no coincide con el conteo por billetes y monedas.");
  }
  const justification = (opts.justification ?? "").trim().slice(0, 500);

  const r = await db.transaction(async (tx) => {
    const s = await openSessionOf(user.id, tx);
    if (!s) throw new BizError("no_cash", "No tienes caja abierta.");
    await lockOpenSession(tx, s.id); // si otro envío ya la cerró, falla aquí en vez de pisar el cierre
    const moves = await sessionMoves(s.id, tx);
    const hasFund = s.fundOpening > 0 || moves.some((m) => m.pocket === "fund");
    if (hasFund && (fundCounted === undefined || fundCounted === null || !Number.isInteger(fundCounted) || fundCounted < 0)) {
      throw new BizError("invalid_fund", "Cuenta también el efectivo del fondo aparte.");
    }
    const r = closeDouble(expectedByPocket(moves), { drawer: counted, fund: fundCounted }, hasFund);
    const { expected, difference, status } = r.drawer;
    const must = needsJustification(difference) || (!!r.fund && needsJustification(r.fund.difference));
    if (must && justification.length < JUSTIFICATION_MIN) return { pending: true as const, sessionId: s.id, r };

    await tx
      .update(schema.cashSessions)
      .set({
        closedAt: new Date(), closedBy: user.id, expected, counted, difference, notes: notes.trim() || null,
        countedDetail: detail, justification: must ? justification : justification || null,
        ...(r.fund ? { fundExpected: r.fund.expected, fundCounted: r.fund.counted, fundDifference: r.fund.difference } : {}),
      })
      .where(eq(schema.cashSessions.id, s.id));
    await audit(
      tx, user, "close", "cash_session", s.id,
      `Cerró caja #${s.id}: esperado ${expected / 100}, contado ${counted / 100} (${status})` +
        (r.fund ? `; fondo aparte esperado ${r.fund.expected / 100}, contado ${r.fund.counted / 100} (${r.fund.status})` : "") +
        (justification ? `. Justificación: ${justification}` : ""),
      { expected, counted, difference, status, denominations: detail, justification: justification || null, ...(r.fund ? { fund: r.fund } : {}) },
    );
    return { pending: false as const, sessionId: s.id, r };
  });

  const { expected, counted: c, difference, status } = r.r.drawer;
  const fund = r.r.fund;
  if (r.pending) {
    // El conteo ya quedó confirmado: se registra aunque no se cierre, así recontar después queda a la vista
    await db.transaction((tx) =>
      audit(tx, user, "close_count", "cash_session", r.sessionId,
        `Conteo ciego de caja #${r.sessionId}: contado ${c / 100}, ${status} de ${Math.abs(difference) / 100}; falta justificar la diferencia`,
        { expected, counted: c, difference, status, denominations: detail, ...(fund ? { fund } : {}) }),
    );
    throw new BizError(
      "needs_justification",
      `La diferencia pasa de ${formatMoney(JUSTIFY_THRESHOLD)}: explica qué pasó para poder cerrar.`,
      { expected, counted: c, difference, status, fund: fund ? { expected: fund.expected, counted: fund.counted, difference: fund.difference, status: fund.status } : null },
    );
  }
  return {
    sessionId: r.sessionId, expected, counted: c, difference, status, fund,
    message: `Cajón: ${closeText(r.r.drawer, formatMoney)}` + (fund ? ` · Fondo aparte: ${closeText(fund, formatMoney)}` : ""),
  };
}

/* ───────────────────────── Reportes X (parcial) y Z (cierre) ───────────────────────── */

/**
 * Corte del turno: X si sigue abierto (se calcula al momento, no cierra nada), Z si ya cerró (usa lo guardado en el cierre).
 * Solo lo ve quien abrió el turno o quien tiene `cash.audit`. null si no existe o no le corresponde.
 */
export async function shiftReport(viewer: SessionUser, sessionId: number) {
  if (!Number.isInteger(sessionId) || sessionId <= 0) return null;
  const closer = alias(schema.users, "closer");
  const [row] = await db
    .select({ s: schema.cashSessions, openedBy: schema.users.name, closedBy: closer.name })
    .from(schema.cashSessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.cashSessions.userId))
    .leftJoin(closer, eq(closer.id, schema.cashSessions.closedBy))
    .where(eq(schema.cashSessions.id, sessionId));
  if (!row) return null;
  const s = row.s;
  if (s.userId !== viewer.id && !can(viewer.role, "cash.audit")) return null;

  const sales = schema.sales;
  const inShift = eq(sales.cashSessionId, s.id);
  const cm = schema.customerCreditMoves;
  const [[tot], byMethod, [voided], returns, moves, [exp], [creditSold], creditPays] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${sales.total}),0)::bigint` }).from(sales).where(and(inShift, eq(sales.status, "completed"))),
    db.select({ name: schema.paymentMethods.name, n: sql<number>`count(distinct ${sales.id})::int`, total: sql<number>`coalesce(sum(${schema.salePayments.applied}),0)::bigint` })
      .from(schema.salePayments)
      .innerJoin(sales, eq(sales.id, schema.salePayments.saleId))
      .innerJoin(schema.paymentMethods, eq(schema.paymentMethods.id, schema.salePayments.methodId))
      .where(and(inShift, eq(sales.status, "completed")))
      .groupBy(schema.paymentMethods.name).orderBy(schema.paymentMethods.name),
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${sales.total}),0)::bigint` }).from(sales).where(and(inShift, eq(sales.status, "voided"))),
    // Reembolsado de verdad: lo que se rebajó del fiado no salió por ningún método
    db.select({ name: schema.paymentMethods.name, n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${schema.saleReturns.total} - ${schema.saleReturns.creditAmount}),0)::bigint` })
      .from(schema.saleReturns)
      .innerJoin(schema.paymentMethods, eq(schema.paymentMethods.id, schema.saleReturns.refundMethodId))
      .where(and(eq(schema.saleReturns.cashSessionId, s.id), sql`${schema.saleReturns.total} > ${schema.saleReturns.creditAmount}`))
      .groupBy(schema.paymentMethods.name).orderBy(schema.paymentMethods.name),
    db.select({ type: schema.cashMoves.type, amount: schema.cashMoves.amount, pocket: schema.cashMoves.pocket, expenseKind: schema.expenses.kind })
      .from(schema.cashMoves)
      .leftJoin(schema.expenses, eq(schema.expenses.id, schema.cashMoves.expenseId))
      .where(eq(schema.cashMoves.sessionId, s.id)),
    // Gastos pagados con otra plata (no salen del cajón) pero registrados en el turno
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${schema.expenses.amount}),0)::bigint` })
      .from(schema.expenses).where(and(eq(schema.expenses.sessionId, s.id), eq(schema.expenses.paidFrom, "other"))),
    // Fiado: vendido a crédito en el turno (es venta, pero no dinero recibido)
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${sales.creditAmount}),0)::bigint` })
      .from(sales).where(and(inShift, eq(sales.status, "completed"), sql`${sales.creditAmount} > 0`)),
    // Abonos de fiado recibidos en el turno, por método (los de efectivo también están en el cajón)
    db.select({ name: schema.paymentMethods.name, kind: schema.paymentMethods.kind, n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${cm.amount}),0)::bigint` })
      .from(cm)
      .innerJoin(schema.paymentMethods, eq(schema.paymentMethods.id, cm.methodId))
      .where(and(eq(cm.cashSessionId, s.id), eq(cm.type, "payment")))
      .groupBy(schema.paymentMethods.name, schema.paymentMethods.kind).orderBy(schema.paymentMethods.name),
  ]);
  const b = sessionBreakdown(moves);
  const hasFund = s.fundOpening > 0 || moves.some((m) => m.pocket === "fund");
  const closed = s.closedAt !== null;
  const n = (v: number | string) => Number(v);
  return {
    kind: closed ? ("Z" as const) : ("X" as const),
    id: s.id,
    userId: s.userId,
    openedBy: row.openedBy,
    closedBy: row.closedBy ?? (closed ? row.openedBy : null),
    openedAt: s.openedAt.toISOString(),
    closedAt: s.closedAt?.toISOString() ?? null,
    sales: { count: tot.n, total: n(tot.total) },
    byMethod: byMethod.map((m) => ({ name: m.name, count: m.n, total: n(m.total) })),
    voided: { count: voided.n, total: n(voided.total) },
    returns: returns.map((r) => ({ name: r.name, count: r.n, total: n(r.total) })),
    otherExpenses: { count: exp.n, total: n(exp.total) },
    credit: {
      sold: { count: creditSold.n, total: n(creditSold.total) },
      payments: creditPays.map((p) => ({ name: p.name, cash: p.kind === "cash", count: p.n, total: n(p.total) })),
    },
    drawer: b.drawer,
    fund: hasFund ? b.fund : null,
    // Z: lo que quedó guardado al cerrar; X: lo que debería haber en este momento
    expected: closed ? (s.expected ?? b.drawer.expected) : b.drawer.expected,
    close: closed
      ? {
          counted: s.counted, difference: s.difference, notes: s.notes, justification: s.justification,
          detail: (s.countedDetail as DenominationCount | null) ?? null,
          fund: hasFund ? { expected: s.fundExpected, counted: s.fundCounted, difference: s.fundDifference } : null,
        }
      : null,
  };
}
export type ShiftReport = NonNullable<Awaited<ReturnType<typeof shiftReport>>>;
