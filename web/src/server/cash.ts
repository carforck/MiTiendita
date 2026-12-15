import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { closeDouble, closeText, expectedByPocket, expectedCash } from "@/domain/cash";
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

/**
 * Cierra el turno con arqueo. Si el turno tuvo fondo aparte, `fundCounted` es obligatorio y se cuadra por separado.
 * Compatible con la firma anterior `closeCash(user, counted, notes)`.
 */
export async function closeCash(user: SessionUser, counted: Cents, notes: string, fundCounted?: Cents | null) {
  if (!Number.isInteger(counted) || counted < 0) throw new BizError("invalid", "El conteo no es válido.");
  return db.transaction(async (tx) => {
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
    await tx
      .update(schema.cashSessions)
      .set({
        closedAt: new Date(), expected, counted, difference, notes: notes.trim() || null,
        ...(r.fund ? { fundExpected: r.fund.expected, fundCounted: r.fund.counted, fundDifference: r.fund.difference } : {}),
      })
      .where(eq(schema.cashSessions.id, s.id));
    await audit(
      tx, user, "close", "cash_session", s.id,
      `Cerró caja #${s.id}: esperado ${expected / 100}, contado ${counted / 100} (${status})` +
        (r.fund ? `; fondo aparte esperado ${r.fund.expected / 100}, contado ${r.fund.counted / 100} (${r.fund.status})` : ""),
      { expected, counted, difference, status, ...(r.fund ? { fund: r.fund } : {}) },
    );
    return {
      expected, counted, difference, status, fund: r.fund,
      message: `Cajón: ${closeText(r.drawer, formatMoney)}` + (r.fund ? ` · Fondo aparte: ${closeText(r.fund, formatMoney)}` : ""),
    };
  });
}
