import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { can, type Permission, type Role } from "@/domain/permissions";
import { BizError } from "./errors";

const COOKIE = "mt_session";
const DEV_ROLE_COOKIE = "mt_dev_role";

/**
 * MODO PRUEBA: con AUTH_DISABLED=true no se pide login y se actúa como el usuario sembrado del rol
 * elegido en el selector "Ver como". Los permisos se siguen aplicando. Nunca se permite en producción.
 */
export const authDisabled = process.env.AUTH_DISABLED === "true";
if (authDisabled && process.env.NODE_ENV === "production") {
  throw new Error("AUTH_DISABLED=true no está permitido en producción.");
}
const ROLES: Role[] = ["admin", "cajero", "comprador"];
const SESSION_HOURS = 12;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export async function login(email: string, password: string): Promise<SessionUser | null> {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email.trim().toLowerCase()));
  // Compara siempre para no revelar si el correo existe por tiempo de respuesta
  const ok = await bcrypt.compare(password, u?.passwordHash ?? "$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva");
  if (!u || !ok || !u.active) return null;
  return startSession(u.id);
}

export async function logout() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.delete(schema.sessions).where(eq(schema.sessions.id, hash(t)));
  jar.delete(COOKIE);
}

/** Usuario de la petición (memoizado por render). Revalida que la cuenta siga activa. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  if (authDisabled) {
    const wanted = (await cookies()).get(DEV_ROLE_COOKIE)?.value as Role | undefined;
    const role = wanted && ROLES.includes(wanted) ? wanted : "admin";
    const [u] = await db
      .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role })
      .from(schema.users)
      .where(and(eq(schema.users.role, role), eq(schema.users.active, true)))
      .orderBy(schema.users.id)
      .limit(1);
    return u ?? null;
  }
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [row] = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role, active: schema.users.active })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, hash(t)), gt(schema.sessions.expiresAt, sql`now()`)));
  if (!row || !row.active) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role };
});

/** Para páginas: redirige a login o a inicio si falta permiso. */
export async function requirePage(perm?: Permission): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (perm && !can(u.role, perm)) redirect("/");
  return u;
}

/** Para Server Actions: lanza error de negocio (las acciones son alcanzables por POST directo). */
export async function requireAction(perm?: Permission): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw new BizError("unauthenticated", "Tu sesión expiró. Vuelve a iniciar sesión.");
  if (perm && !can(u.role, perm)) throw new BizError("forbidden", "No tienes permiso para esta acción.");
  return u;
}

/**
 * MODO DEMO (DEMO_LOGIN=true): el login muestra un botón por rol que abre una sesión real
 * del primer usuario activo de ese rol, sin contraseña. Sirve para mostrar la app publicada;
 * quitar la variable antes de cargar datos reales (cualquiera con el enlace entra como admin).
 */
export const demoLogin = process.env.DEMO_LOGIN === "true";

export async function loginAsRole(role: string): Promise<SessionUser> {
  if (!demoLogin && !authDisabled) throw new BizError("forbidden", "El acceso de demostración está apagado.");
  if (!ROLES.includes(role as Role)) throw new BizError("invalid", "Rol no válido.");
  const [u] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.role, role as Role), eq(schema.users.active, true)))
    .orderBy(schema.users.id)
    .limit(1);
  if (!u) throw new BizError("not_found", "No hay un usuario activo con ese rol.");
  if (authDisabled) { await setDevRole(role); return (await currentUser())!; }
  return startSession(u.id);
}

async function startSession(userId: number): Promise<SessionUser> {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await db.insert(schema.sessions).values({ id: hash(token), userId: u.id, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

/** Deja en Auditoría la solicitud de ayuda con la contraseña, solo si la cuenta existe y está activa. */
export async function requestPasswordHelp(email: string) {
  const [u] = await db.select({ id: schema.users.id, name: schema.users.name, active: schema.users.active }).from(schema.users).where(eq(schema.users.email, email));
  if (!u || !u.active) return;
  await db.insert(schema.auditLog).values({
    userId: null, userName: u.name, action: "password_help", entity: "user", entityId: u.id,
    summary: `${u.name} pidió ayuda con su contraseña desde el login. Restablécela en Usuarios → Contraseña.`,
  });
}

/** Solo en modo prueba: cambia el rol con el que se navega. */
export async function setDevRole(role: string) {
  if (!authDisabled) throw new BizError("forbidden", "Solo disponible en modo prueba.");
  if (!ROLES.includes(role as Role)) throw new BizError("invalid", "Rol no válido.");
  (await cookies()).set(DEV_ROLE_COOKIE, role, { httpOnly: true, sameSite: "lax", path: "/" });
}

/** Hash de la sesión de esta petición (para cerrar las demás sesiones del usuario y no esta). */
export async function currentSessionId(): Promise<string | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  return t ? hash(t) : null;
}
