import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { closeResult, expectedCash } from "@/domain/cash";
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

export async function sessionMoves(sessionId: number, tx: Tx | typeof db = db) {
  return tx.select().from(schema.cashMoves).where(eq(schema.cashMoves.sessionId, sessionId)).orderBy(asc(schema.cashMoves.id));
}

export async function openCash(user: SessionUser, opening: Cents) {
  if (!Number.isInteger(opening) || opening < 0) throw new BizError("invalid", "El fondo inicial no es válido.");
  return db.transaction(async (tx) => {
    if (await openSessionOf(user.id, tx)) throw new BizError("already_open", "Ya tienes una caja abierta.");
    const [s] = await tx.insert(schema.cashSessions).values({ userId: user.id, openingAmount: opening }).returning();
    await tx.insert(schema.cashMoves).values({ sessionId: s.id, type: "opening", amount: opening, userId: user.id });
    await audit(tx, user, "open", "cash_session", s.id, `Abrió caja #${s.id} con fondo ${opening / 100}`);
    return s;
  });
}

export async function cashInOut(user: SessionUser, type: "cash_in" | "cash_out", amount: Cents, note: string) {
  if (!Number.isInteger(amount) || amount <= 0) throw new BizError("invalid", "El monto debe ser mayor a cero.");
  if (note.trim().length < 3) throw new BizError("invalid", "Escribe el motivo del movimiento.");
  return db.transaction(async (tx) => {
    const s = await openSessionOf(user.id, tx);
    if (!s) throw new BizError("no_cash", "Abre la caja primero.");
    await tx.select().from(schema.cashSessions).where(eq(schema.cashSessions.id, s.id)).for("update");
    if (type === "cash_out") {
      const exp = expectedCash(await sessionMoves(s.id, tx));
      if (amount > exp) throw new BizError("insufficient", "No hay suficiente efectivo en caja para ese retiro.");
    }
    await tx.insert(schema.cashMoves).values({ sessionId: s.id, type, amount, note: note.trim(), userId: user.id });
    await audit(tx, user, type, "cash_session", s.id, `${type === "cash_in" ? "Entrada" : "Salida"} de ${amount / 100}: ${note.trim()}`);
  });
}

export async function closeCash(user: SessionUser, counted: Cents, notes: string) {
  if (!Number.isInteger(counted) || counted < 0) throw new BizError("invalid", "El conteo no es válido.");
  return db.transaction(async (tx) => {
    const s = await openSessionOf(user.id, tx);
    if (!s) throw new BizError("no_cash", "No tienes caja abierta.");
    await tx.select().from(schema.cashSessions).where(eq(schema.cashSessions.id, s.id)).for("update");
    const expected = expectedCash(await sessionMoves(s.id, tx));
    const r = closeResult(expected, counted);
    await tx
      .update(schema.cashSessions)
      .set({ closedAt: new Date(), expected, counted, difference: r.difference, notes: notes.trim() || null })
      .where(eq(schema.cashSessions.id, s.id));
    await audit(tx, user, "close", "cash_session", s.id, `Cerró caja #${s.id}: esperado ${expected / 100}, contado ${counted / 100} (${r.status})`, { expected, counted, ...r });
    return { expected, counted, ...r };
  });
}
