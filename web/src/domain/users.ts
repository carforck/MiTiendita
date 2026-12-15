/** Reglas puras de cuentas de usuario (sin BD): validación de datos y la regla del "último admin activo". */
import { PERMISSIONS, ROLE_PERMISSIONS, type Permission, type Role } from "./permissions";

export const USER_ROLES: readonly Role[] = ["admin", "cajero", "comprador"];
export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const EMAIL_MAX = 254;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // bcrypt ignora lo que pase de 72 bytes

export type Check<T> = { ok: true; value: T } | { ok: false; error: string };

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Nombre: se recortan y colapsan espacios; 2–120 caracteres. */
export function validateName(raw: unknown): Check<string> {
  const v = String(raw ?? "").trim().replace(/\s+/g, " ");
  if (v.length < NAME_MIN) return { ok: false, error: `El nombre debe tener al menos ${NAME_MIN} caracteres.` };
  if (v.length > NAME_MAX) return { ok: false, error: `El nombre no puede pasar de ${NAME_MAX} caracteres.` };
  return { ok: true, value: v };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validateEmail(raw: unknown): Check<string> {
  const v = normalizeEmail(String(raw ?? ""));
  if (!v) return { ok: false, error: "Escribe el correo." };
  if (v.length > EMAIL_MAX || !EMAIL_RE.test(v)) return { ok: false, error: "El correo no es válido." };
  return { ok: true, value: v };
}

export function validatePassword(raw: unknown): Check<string> {
  const v = String(raw ?? "");
  if (v.length < PASSWORD_MIN) return { ok: false, error: `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres.` };
  if (new TextEncoder().encode(v).length > PASSWORD_MAX) return { ok: false, error: `La contraseña no puede pasar de ${PASSWORD_MAX} caracteres.` };
  if (v.trim().length === 0) return { ok: false, error: "La contraseña no puede ser solo espacios." };
  return { ok: true, value: v };
}

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (USER_ROLES as readonly string[]).includes(v);
}

export interface UserState {
  id: number;
  role: Role;
  active: boolean;
}

export type GuardError = "self_deactivate" | "self_demote" | "last_admin";
export const GUARD_MSG: Record<GuardError, string> = {
  self_deactivate: "No puedes desactivar tu propia cuenta.",
  self_demote: "No puedes quitarte el rol de administrador a ti mismo.",
  last_admin: "Debe quedar al menos un administrador activo.",
};

/**
 * Valida un cambio de rol/estado sobre `target`.
 * `activeAdmins` = número de administradores activos ANTES del cambio (leído con bloqueo).
 */
export function checkUserChange(
  actorId: number,
  target: UserState,
  next: { role: Role; active: boolean },
  activeAdmins: number,
): GuardError | null {
  if (actorId === target.id) {
    if (target.active && !next.active) return "self_deactivate";
    if (target.role === "admin" && next.role !== "admin") return "self_demote";
  }
  const wasActiveAdmin = target.role === "admin" && target.active;
  const willBeActiveAdmin = next.role === "admin" && next.active;
  if (wasActiveAdmin && !willBeActiveAdmin && activeAdmins - 1 < 1) return "last_admin";
  return null;
}

/** ¿El cambio obliga a cerrar las sesiones abiertas del usuario? */
export function invalidatesSessions(before: UserState & { email: string }, after: { role: Role; active: boolean; email: string }): boolean {
  return (before.active && !after.active) || before.role !== after.role || before.email !== after.email;
}

/** Descripción legible de cada permiso, para que el dueño revise accesos. */
export const PERMISSION_LABEL: Record<Permission, string> = {
  "sale.create": "Vender y cobrar en el POS",
  "sale.view_all": "Ver las ventas de todos (sin esto, solo las propias)",
  "sale.void": "Anular ventas",
  "sale.discount": "Aplicar descuentos",
  "return.create": "Registrar devoluciones",
  "cash.operate": "Abrir y cerrar su turno de caja, entradas y salidas",
  "cash.audit": "Ver turnos y arqueos de todos",
  "product.manage": "Crear y editar productos",
  "product.price": "Cambiar precios de venta",
  "stock.adjust": "Ajustar inventario",
  "purchase.manage": "Registrar compras",
  "expense.create": "Registrar gastos y pagos a proveedores (ve solo los suyos)",
  "expense.review": "Ver todos los gastos y aprobarlos o rechazarlos",
  "report.view": "Ver reportes y resumen",
  "audit.view": "Ver la auditoría",
  "user.manage": "Gestionar usuarios y roles",
  "settings.manage": "Configurar métodos de pago y ajustes de la tienda",
  "credit.sell": "Vender a fiado (dentro del cupo del cliente)",
  "credit.collect": "Registrar abonos de fiado y cobrar por WhatsApp",
  "credit.manage": "Activar el fiado de un cliente y cambiar su cupo",
};

export function permissionMatrix(): { role: Role; granted: Permission[]; denied: Permission[] }[] {
  return USER_ROLES.map((role) => ({
    role,
    granted: PERMISSIONS.filter((p) => ROLE_PERMISSIONS[role].includes(p)),
    denied: PERMISSIONS.filter((p) => !ROLE_PERMISSIONS[role].includes(p)),
  }));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

const AVATAR_COLORS = ["blue", "green", "orange", "pink", "purple", "teal", "indigo", "red"] as const;
/** Color estable por usuario (mismo id → mismo color). */
export function avatarColor(id: number): (typeof AVATAR_COLORS)[number] {
  return AVATAR_COLORS[Math.abs(id) % AVATAR_COLORS.length];
}
