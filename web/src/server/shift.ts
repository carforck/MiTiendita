import "server-only";
import bcrypt from "bcryptjs";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { sessionBreakdown } from "@/domain/cash";
import type { SessionUser } from "./auth";
import { openSessionOf } from "./cash";

/** Nombre del turno según la hora de apertura (Bogotá): mañana < 12, tarde < 18, noche. */
export function shiftName(openedAt: Date): "mañana" | "tarde" | "noche" {
  const h = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Bogota" }).format(openedAt));
  return h < 12 ? "mañana" : h < 18 ? "tarde" : "noche";
}

/** Resumen del turno abierto del cajero: ventas por método, movimientos de efectivo y lo que debería haber en el cajón. */
export async function shiftSummary(user: SessionUser) {
  const s = await openSessionOf(user.id);
  if (!s) return null;
  const sales = schema.sales;
  const mine = and(eq(sales.cashSessionId, s.id), eq(sales.status, "completed"));
  const [[tot], byMethod, [last], moves] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${sales.total}),0)::bigint` }).from(sales).where(mine),
    db.select({ name: schema.paymentMethods.name, total: sql<number>`coalesce(sum(${schema.salePayments.applied}),0)::bigint` })
      .from(schema.salePayments)
      .innerJoin(sales, eq(sales.id, schema.salePayments.saleId))
      .innerJoin(schema.paymentMethods, eq(schema.paymentMethods.id, schema.salePayments.methodId))
      .where(mine).groupBy(schema.paymentMethods.name).orderBy(schema.paymentMethods.name),
    db.select({ id: sales.id, total: sales.total, createdAt: sales.createdAt }).from(sales).where(mine).orderBy(desc(sales.id)).limit(1),
    db.select({ type: schema.cashMoves.type, amount: schema.cashMoves.amount, pocket: schema.cashMoves.pocket, expenseKind: schema.expenses.kind })
      .from(schema.cashMoves)
      .leftJoin(schema.expenses, eq(schema.expenses.id, schema.cashMoves.expenseId))
      .where(eq(schema.cashMoves.sessionId, s.id)),
  ]);
  const b = sessionBreakdown(moves);
  return {
    id: s.id,
    openedAt: s.openedAt.toISOString(),
    shift: shiftName(s.openedAt),
    openedBy: user.name,
    count: tot.n,
    total: Number(tot.total),
    byMethod: byMethod.map((m) => ({ name: m.name, total: Number(m.total) })),
    lastSale: last ? { id: last.id, total: Number(last.total), at: last.createdAt.toISOString() } : null,
    drawer: b.drawer,
  };
}
export type ShiftSummary = NonNullable<Awaited<ReturnType<typeof shiftSummary>>>;

/** Verifica la contraseña del usuario actual para quitar la pausa de la pantalla. */
export async function checkOwnPassword(user: SessionUser, password: string): Promise<boolean> {
  const [u] = await db.select({ hash: schema.users.passwordHash, active: schema.users.active }).from(schema.users).where(eq(schema.users.id, user.id));
  return !!u?.active && (await bcrypt.compare(password, u.hash));
}
