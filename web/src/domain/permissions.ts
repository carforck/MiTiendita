/** Permisos fijos en código (propuesta de la auditoría). El rol define el conjunto. */
export const PERMISSIONS = [
  "sale.create",
  "sale.view_all", // sin este, el usuario solo ve sus ventas (R21)
  "sale.void",
  "sale.discount",
  "return.create",
  "cash.operate", // abrir/cerrar su propio turno, entradas/salidas
  "cash.audit", // ver todos los turnos y arqueos
  "product.manage",
  "product.price",
  "stock.adjust",
  "purchase.manage",
  "report.view",
  "audit.view",
  "user.manage",
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Role = "admin" | "cajero" | "comprador";

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: PERMISSIONS,
  cajero: ["sale.create", "cash.operate"],
  comprador: ["product.manage", "purchase.manage", "stock.adjust"],
};
export const ROLE_LABEL: Record<Role, string> = { admin: "Administrador", cajero: "Cajero", comprador: "Comprador" };

export function can(role: Role, p: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(p);
}
