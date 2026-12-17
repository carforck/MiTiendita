import type { Permission, Role } from "../domain/permissions";

/**
 * Temas de la Ayuda. El contenido vive en docs/ayuda/<slug>.md (raíz del repo): la app lo lee y lo muestra,
 * y en el repo sirve de manual. Al agregar o cambiar una función, actualizar su página y Novedades
 * en el mismo commit (ver CLAUDE.md). Ícono y color: los mismos del menú (components/nav.tsx).
 */
export type HelpIconName =
  | "rocket" | "megaphone" | "house" | "shopping-bag" | "banknote" | "wallet" | "receipt" | "users" | "receipt-text"
  | "boxes" | "truck" | "clipboard-list" | "shield-check" | "user-cog" | "credit-card" | "sparkles" | "user-round";

export type HelpTopic = {
  slug: string;
  title: string;
  icon: HelpIconName;
  /** Nombre de la paleta TINT (components/icons.tsx). */
  color: "blue" | "green" | "red" | "orange" | "amber" | "pink" | "purple" | "teal" | "indigo" | "gray";
  /** Roles que usan este módulo en el día a día. Todos pueden leer todas las páginas. */
  roles: readonly Role[];
  kind: "guia" | "modulo";
  /** Pantalla de la app a la que lleva el botón "Ir a…" (si el rol la puede abrir). */
  href?: string;
  /** Permiso que pide esa pantalla (el mismo del menú). */
  perm?: Permission;
};

const ALL: readonly Role[] = ["admin", "cajero", "comprador"];

export const HELP_TOPICS: readonly HelpTopic[] = [
  { slug: "primeros-pasos", title: "Primeros pasos", icon: "rocket", color: "green", roles: ["admin", "cajero"], kind: "guia" },
  { slug: "novedades", title: "Novedades", icon: "megaphone", color: "orange", roles: ALL, kind: "guia" },
  { slug: "inicio", title: "Inicio", icon: "house", color: "indigo", roles: ALL, kind: "modulo", href: "/" },
  { slug: "vender", title: "Vender", icon: "shopping-bag", color: "green", roles: ["admin", "cajero"], kind: "modulo", href: "/pos", perm: "sale.create" },
  { slug: "cobro", title: "Cobro", icon: "banknote", color: "green", roles: ["admin", "cajero"], kind: "modulo", href: "/pos", perm: "sale.create" },
  { slug: "caja", title: "Caja", icon: "wallet", color: "orange", roles: ["admin", "cajero"], kind: "modulo", href: "/caja", perm: "cash.operate" },
  { slug: "ventas", title: "Ventas", icon: "receipt", color: "blue", roles: ["admin", "cajero"], kind: "modulo", href: "/ventas", perm: "sale.create" },
  { slug: "clientes", title: "Clientes y fiado", icon: "users", color: "pink", roles: ["admin", "cajero"], kind: "modulo", href: "/clientes", perm: "sale.create" },
  { slug: "gastos", title: "Gastos", icon: "receipt-text", color: "purple", roles: ["admin", "cajero"], kind: "modulo", href: "/gastos", perm: "expense.create" },
  { slug: "productos", title: "Productos", icon: "boxes", color: "amber", roles: ["admin", "comprador"], kind: "modulo", href: "/productos", perm: "product.manage" },
  { slug: "compras", title: "Compras", icon: "truck", color: "teal", roles: ["admin", "comprador"], kind: "modulo", href: "/compras", perm: "purchase.manage" },
  { slug: "kardex", title: "Kardex e inventario", icon: "clipboard-list", color: "red", roles: ["admin", "comprador"], kind: "modulo", href: "/inventario", perm: "stock.adjust" },
  { slug: "auditoria", title: "Auditoría", icon: "shield-check", color: "purple", roles: ["admin"], kind: "modulo", href: "/auditoria", perm: "audit.view" },
  { slug: "usuarios", title: "Usuarios", icon: "user-cog", color: "gray", roles: ["admin"], kind: "modulo", href: "/usuarios", perm: "user.manage" },
  { slug: "metodos-pago", title: "Métodos de pago", icon: "credit-card", color: "indigo", roles: ["admin"], kind: "modulo", href: "/metodos-pago", perm: "settings.manage" },
  { slug: "ayudante", title: "Ayudante", icon: "sparkles", color: "blue", roles: ["admin", "cajero"], kind: "modulo" },
  { slug: "perfil", title: "Mi perfil", icon: "user-round", color: "blue", roles: ALL, kind: "modulo", href: "/perfil" },
];

export const helpTopic = (slug: string) => HELP_TOPICS.find((t) => t.slug === slug) ?? null;

/** Secciones que toda página de módulo debe tener (las revisa un test). */
export const MODULE_SECTIONS = ["Para qué sirve", "Cómo hacerlo", "Quién puede", "Atajos", "Preguntas frecuentes"] as const;
