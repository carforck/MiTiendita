import "server-only";
import bcrypt from "bcryptjs";
import { and, desc, eq, gte, isNull, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { validatePassword } from "@/domain/users";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";

const BCRYPT_COST = 10;
const startOfToday = sql`(date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota')`;

/** Lo que cada persona ve de sí misma: sus ventas, su turno y su cuenta. */
export async function myProfile(user: SessionUser) {
  const s = schema.sales;
  const mine = and(eq(s.userId, user.id), eq(s.status, "completed"));
  const [[today], [month], recent, [shift], [acct]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${s.total}),0)::bigint` }).from(s).where(and(mine, gte(s.createdAt, startOfToday))),
    db.select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${s.total}),0)::bigint` }).from(s).where(and(mine, gte(s.createdAt, sql`now() - interval '30 days'`))),
    db.select({ id: s.id, total: s.total, status: s.status, createdAt: s.createdAt }).from(s).where(eq(s.userId, user.id)).orderBy(desc(s.createdAt)).limit(5),
    db.select({ id: schema.cashSessions.id, openedAt: schema.cashSessions.openedAt }).from(schema.cashSessions)
      .where(and(eq(schema.cashSessions.userId, user.id), isNull(schema.cashSessions.closedAt))).limit(1),
    db.select({ createdAt: schema.users.createdAt }).from(schema.users).where(eq(schema.users.id, user.id)),
  ]);
  return {
    today: { n: today.n, total: Number(today.total) },
    month: { n: month.n, total: Number(month.total) },
    recent,
    openShift: shift ?? null,
    memberSince: acct?.createdAt ?? null,
  };
}

/** Cambiar la propia contraseña: pide la actual y cierra las demás sesiones (no la de este dispositivo). */
export async function changeOwnPassword(user: SessionUser, current: unknown, next: unknown, keepSessionId: string | null) {
  const v = validatePassword(next);
  if (!v.ok) throw new BizError("invalid", v.error, { field: "next" });
  const [u] = await db.select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, user.id));
  if (!u || !(await bcrypt.compare(String(current ?? ""), u.hash))) {
    throw new BizError("invalid", "La contraseña actual no es correcta.", { field: "current" });
  }
  if (await bcrypt.compare(v.value, u.hash)) throw new BizError("invalid", "La nueva contraseña debe ser distinta de la actual.", { field: "next" });
  const passwordHash = await bcrypt.hash(v.value, BCRYPT_COST);
  return db.transaction(async (tx) => {
    await tx.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, user.id));
    const others = keepSessionId
      ? and(eq(schema.sessions.userId, user.id), ne(schema.sessions.id, keepSessionId))
      : eq(schema.sessions.userId, user.id);
    const closed = (await tx.delete(schema.sessions).where(others).returning({ id: schema.sessions.id })).length;
    await audit(tx, user, "password_change", "user", user.id, `${user.name} cambió su contraseña`, { otherSessionsClosed: closed });
    return { otherSessionsClosed: closed };
  });
}
