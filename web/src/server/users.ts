import "server-only";
import bcrypt from "bcryptjs";
import { and, asc, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import type { Role } from "@/domain/permissions";
import { ROLE_LABEL, can as canRole } from "@/domain/permissions";
import {
  checkUserChange, GUARD_MSG, invalidatesSessions, isRole, validateEmail, validateName, validatePassword, type Check,
} from "@/domain/users";
import { validatePin } from "@/domain/pin";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";

const BCRYPT_COST = 10;
/** Serializa todas las escrituras de cuentas: la regla "último admin activo" depende de varias filas. */
const USERS_LOCK = 0x4d54_5553; // "MTUS"

export interface UserRow {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  createdAt: Date;
  sessions: number;
}

export async function listUsers(): Promise<UserRow[]> {
  const rows = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role, active: schema.users.active, createdAt: schema.users.createdAt })
    .from(schema.users)
    .orderBy(desc(schema.users.active), asc(schema.users.name));
  const counts = rows.length
    ? await db
        .select({ userId: schema.sessions.userId, n: sql<number>`count(*)::int` })
        .from(schema.sessions)
        .where(and(inArray(schema.sessions.userId, rows.map((r) => r.id)), gt(schema.sessions.expiresAt, sql`now()`)))
        .groupBy(schema.sessions.userId)
    : [];
  const byUser = new Map(counts.map((c) => [c.userId, c.n]));
  return rows.map((r) => ({ ...r, sessions: byUser.get(r.id) ?? 0 }));
}

function must<T>(c: Check<T>, field: string): T {
  if (!c.ok) throw new BizError("invalid", c.error, { field });
  return c.value;
}

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}
const EMAIL_TAKEN = () => new BizError("email_taken", "Ya existe un usuario con ese correo.", { field: "email" });

export async function lockUsers(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(${USERS_LOCK})`);
}

async function emailTaken(tx: Tx, email: string, exceptId?: number) {
  const [r] = await tx
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(sql`lower(${schema.users.email}) = ${email}`, exceptId ? ne(schema.users.id, exceptId) : undefined))
    .limit(1);
  return !!r;
}

export async function activeAdmins(tx: Tx): Promise<number> {
  const [r] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.users)
    .where(and(eq(schema.users.role, "admin"), eq(schema.users.active, true)));
  return r?.n ?? 0;
}

async function lockTarget(tx: Tx, id: number) {
  const [u] = await tx.select().from(schema.users).where(eq(schema.users.id, id)).for("update");
  if (!u) throw new BizError("not_found", "El usuario no existe.");
  return u;
}

async function dropSessions(tx: Tx, userId: number): Promise<number> {
  const r = await tx.delete(schema.sessions).where(eq(schema.sessions.userId, userId)).returning({ id: schema.sessions.id });
  return r.length;
}

export interface CreateUserInput { name: unknown; email: unknown; role: unknown; password: unknown }

export async function createUser(actor: SessionUser, input: CreateUserInput): Promise<{ id: number }> {
  const name = must(validateName(input.name), "name");
  const email = must(validateEmail(input.email), "email");
  if (!isRole(input.role)) throw new BizError("invalid", "Elige un rol válido.", { field: "role" });
  const role = input.role;
  const password = must(validatePassword(input.password), "password");
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST); // fuera de la transacción: no retener el bloqueo

  try {
    return await db.transaction(async (tx) => {
      await lockUsers(tx);
      if (await emailTaken(tx, email)) throw EMAIL_TAKEN();
      const [u] = await tx.insert(schema.users).values({ name, email, role, passwordHash, active: true }).returning({ id: schema.users.id });
      await audit(tx, actor, "create", "user", u.id, `Creó el usuario ${name} (${email}) como ${ROLE_LABEL[role]}`, { name, email, role });
      return { id: u.id };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw EMAIL_TAKEN();
    throw e;
  }
}

export interface UpdateUserInput { name: unknown; email: unknown; role: unknown; active: unknown }

export async function updateUser(actor: SessionUser, id: number, input: UpdateUserInput): Promise<{ sessionsClosed: number; changed: boolean }> {
  if (!Number.isInteger(id) || id <= 0) throw new BizError("invalid", "Usuario no válido.");
  const name = must(validateName(input.name), "name");
  const email = must(validateEmail(input.email), "email");
  if (!isRole(input.role)) throw new BizError("invalid", "Elige un rol válido.", { field: "role" });
  const role = input.role;
  if (typeof input.active !== "boolean") throw new BizError("invalid", "Estado no válido.", { field: "active" });
  const active = input.active;

  try {
    return await db.transaction(async (tx) => {
      await lockUsers(tx);
      const before = await lockTarget(tx, id);
      const guard = checkUserChange(actor.id, before, { role, active }, await activeAdmins(tx));
      if (guard) throw new BizError(guard, GUARD_MSG[guard]);
      if (email !== before.email && (await emailTaken(tx, email, id))) throw EMAIL_TAKEN();

      const changes: Record<string, { from: unknown; to: unknown }> = {};
      if (name !== before.name) changes.name = { from: before.name, to: name };
      if (email !== before.email) changes.email = { from: before.email, to: email };
      if (role !== before.role) changes.role = { from: before.role, to: role };
      if (active !== before.active) changes.active = { from: before.active, to: active };
      if (Object.keys(changes).length === 0) return { sessionsClosed: 0, changed: false };

      await tx.update(schema.users).set({ name, email, role, active }).where(eq(schema.users.id, id));
      const sessionsClosed = invalidatesSessions(before, { role, active, email }) ? await dropSessions(tx, id) : 0;

      const parts: string[] = [];
      if (changes.name) parts.push(`nombre «${before.name}» → «${name}»`);
      if (changes.email) parts.push(`correo ${before.email} → ${email}`);
      if (changes.active) parts.push(active ? "reactivado" : "desactivado");
      const otherThanRole = Object.keys(changes).some((k) => k !== "role");
      if (otherThanRole) {
        await audit(tx, actor, "update", "user", id, `Editó el usuario ${name}: ${parts.join(", ")}`, { changes: { ...changes, role: undefined }, sessionsClosed });
      }
      if (changes.role) {
        await audit(tx, actor, "role_change", "user", id, `Cambió el rol de ${name}: ${ROLE_LABEL[before.role]} → ${ROLE_LABEL[role]}`, { from: before.role, to: role, sessionsClosed });
      }
      return { sessionsClosed, changed: true };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw EMAIL_TAKEN();
    throw e;
  }
}

export async function resetPassword(actor: SessionUser, id: number, password: unknown): Promise<{ sessionsClosed: number }> {
  if (!Number.isInteger(id) || id <= 0) throw new BizError("invalid", "Usuario no válido.");
  const pwd = must(validatePassword(password), "password");
  const passwordHash = await bcrypt.hash(pwd, BCRYPT_COST);
  return db.transaction(async (tx) => {
    await lockUsers(tx);
    const u = await lockTarget(tx, id);
    await tx.update(schema.users).set({ passwordHash }).where(eq(schema.users.id, id));
    const sessionsClosed = await dropSessions(tx, id);
    // Sin contraseña ni hash en la auditoría
    await audit(tx, actor, "password_reset", "user", id, `Restableció la contraseña de ${u.name}`, { sessionsClosed });
    return { sessionsClosed };
  });
}

/* ───────────────────────── PIN de desbloqueo de la caja ───────────────────────── */

/** ¿El usuario tiene PIN? (la pantalla de pausa pide PIN o contraseña según esto). */
export async function hasPin(userId: number): Promise<boolean> {
  const [u] = await db.select({ pin: schema.users.pinHash }).from(schema.users).where(eq(schema.users.id, userId));
  return !!u?.pin;
}

/** Crear o cambiar el propio PIN: pide la contraseña actual (el PIN es más corto y no debe poder ponerlo cualquiera). */
export async function setOwnPin(user: SessionUser, currentPassword: unknown, pin: unknown, skipPassword = false): Promise<{ replaced: boolean }> {
  const v = validatePin(pin);
  if (!v.ok) throw new BizError("invalid", v.error, { field: "pin" });
  const [u] = await db.select({ hash: schema.users.passwordHash, pin: schema.users.pinHash }).from(schema.users).where(eq(schema.users.id, user.id));
  if (!u) throw new BizError("not_found", "El usuario no existe.");
  if (!skipPassword && !(await bcrypt.compare(String(currentPassword ?? ""), u.hash))) {
    throw new BizError("invalid", "La contraseña no es correcta.", { field: "password" });
  }
  const pinHash = await bcrypt.hash(v.value, BCRYPT_COST);
  return db.transaction(async (tx) => {
    await tx.update(schema.users).set({ pinHash }).where(eq(schema.users.id, user.id));
    // Sin el PIN ni su hash en la auditoría
    await audit(tx, user, u.pin ? "pin_change" : "pin_create", "user", user.id, `${user.name} ${u.pin ? "cambió" : "creó"} su PIN de desbloqueo`);
    return { replaced: !!u.pin };
  });
}

export async function clearOwnPin(user: SessionUser): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(schema.users).set({ pinHash: null }).where(eq(schema.users.id, user.id));
    await audit(tx, user, "pin_remove", "user", user.id, `${user.name} quitó su PIN de desbloqueo`);
  });
}

/** Compara el PIN con el guardado. false si no tiene PIN o la cuenta está inactiva. */
export async function checkOwnPin(user: SessionUser, pin: string): Promise<boolean> {
  const [u] = await db.select({ pin: schema.users.pinHash, active: schema.users.active }).from(schema.users).where(eq(schema.users.id, user.id));
  return !!u?.active && !!u.pin && /^\d{4,6}$/.test(pin) && (await bcrypt.compare(pin, u.pin));
}

/**
 * Autorización en caja: busca un administrador activo (permiso `credit.manage`) cuyo PIN coincida.
 * Devuelve quién autorizó o `null`. Los intentos los limita quien llama.
 */
export async function findAuthorizerByPin(pin: string): Promise<{ id: number; name: string } | null> {
  if (!/^\d{4,6}$/.test(pin)) return null;
  const rows = await db
    .select({ id: schema.users.id, name: schema.users.name, role: schema.users.role, pin: schema.users.pinHash })
    .from(schema.users)
    .where(and(eq(schema.users.active, true), sql`${schema.users.pinHash} is not null`));
  for (const r of rows) {
    if (!canRole(r.role as Role, "credit.manage") || !r.pin) continue;
    if (await bcrypt.compare(pin, r.pin)) return { id: r.id, name: r.name };
  }
  return null;
}
