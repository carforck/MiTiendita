/**
 * Compras a proveedores (R25, hallazgos H5/H7/H8). Reglas puras, sin E/S.
 * - Una compra = cabecera (proveedor + comprobante) con N líneas (corrige H7).
 * - El total se calcula aquí, en céntimos enteros, nunca se recibe del cliente.
 * - La compra actualiza el costo del producto al último costo de compra (corrige H5).
 * - Una compra confirmada es inmutable (corrige H8): no hay reglas de edición ni borrado.
 */
import type { Cents } from "./money";

export const PURCHASE_MAX_QTY = 1_000_000; // R25: cantidad entera entre 1 y 1.000.000
export const PURCHASE_MAX_UNIT_COST: Cents = 9_999_999_99; // R25: 0 < costo ≤ 9.999.999,99
export const INVOICE_MIN_LEN = 3; // R25: comprobante de 3 caracteres o más
export const INVOICE_MAX_LEN = 40;
export const PURCHASE_MAX_LINES = 200;

export interface PurchaseLineInput {
  productId: number;
  quantity: number;
  unitCost: Cents;
}
export interface PurchaseLine extends PurchaseLineInput {
  subtotal: Cents;
}
export type PurchaseError =
  | "empty"
  | "too_many_lines"
  | "invalid_product"
  | "invalid_quantity"
  | "invalid_cost"
  | "cost_conflict"
  | "total_excede";

export const PURCHASE_ERROR_MSG: Record<PurchaseError, string> = {
  empty: "Agrega al menos un producto.",
  too_many_lines: `Una compra admite hasta ${PURCHASE_MAX_LINES} productos.`,
  invalid_product: "Hay un producto no válido.",
  invalid_quantity: `La cantidad debe ser un número entero entre 1 y ${PURCHASE_MAX_QTY.toLocaleString("es-CO")}.`,
  invalid_cost: "El costo unitario debe ser mayor que 0 y como máximo $ 9.999.999,99.",
  cost_conflict: "El mismo producto aparece con costos distintos. Deja un solo costo por producto.",
  total_excede: "El total de la compra supera el máximo permitido.",
};

export const validQuantity = (q: unknown): q is number => Number.isInteger(q) && (q as number) >= 1 && (q as number) <= PURCHASE_MAX_QTY;
export const validUnitCost = (c: unknown): c is Cents => Number.isInteger(c) && (c as number) > 0 && (c as number) <= PURCHASE_MAX_UNIT_COST;

/**
 * Valida y une las líneas (mismo producto → una línea con la cantidad sumada) y calcula el total.
 * Un mismo producto con dos costos distintos se rechaza: no se inventa un promedio.
 */
export function buildPurchase(
  input: PurchaseLineInput[],
): { ok: true; lines: PurchaseLine[]; total: Cents } | { ok: false; error: PurchaseError; productId?: number } {
  if (!Array.isArray(input) || input.length === 0) return { ok: false, error: "empty" };
  if (input.length > PURCHASE_MAX_LINES) return { ok: false, error: "too_many_lines" };
  const merged = new Map<number, PurchaseLineInput>();
  for (const l of input) {
    if (!Number.isInteger(l.productId) || l.productId <= 0) return { ok: false, error: "invalid_product" };
    if (!validQuantity(l.quantity)) return { ok: false, error: "invalid_quantity", productId: l.productId };
    if (!validUnitCost(l.unitCost)) return { ok: false, error: "invalid_cost", productId: l.productId };
    const prev = merged.get(l.productId);
    if (prev) {
      if (prev.unitCost !== l.unitCost) return { ok: false, error: "cost_conflict", productId: l.productId };
      prev.quantity += l.quantity;
      if (prev.quantity > PURCHASE_MAX_QTY) return { ok: false, error: "invalid_quantity", productId: l.productId };
    } else merged.set(l.productId, { productId: l.productId, quantity: l.quantity, unitCost: l.unitCost });
  }
  const lines = [...merged.values()].map((l) => ({ ...l, subtotal: l.quantity * l.unitCost }));
  const total = lines.reduce((s, l) => s + l.subtotal, 0);
  if (!Number.isSafeInteger(total) || lines.some((l) => !Number.isSafeInteger(l.subtotal))) return { ok: false, error: "total_excede" };
  return { ok: true, lines, total };
}

/** Cambios de costo que produce la compra (último costo). Solo lista los que cambian. */
export function costChanges(lines: PurchaseLineInput[], currentCost: Map<number, Cents>): { productId: number; before: Cents; after: Cents }[] {
  return lines
    .filter((l) => currentCost.has(l.productId) && currentCost.get(l.productId) !== l.unitCost)
    .map((l) => ({ productId: l.productId, before: currentCost.get(l.productId)!, after: l.unitCost }));
}

/** Comprobante (factura o remisión): recorta y colapsa espacios. Null si no cumple R25. */
export function normalizeInvoiceRef(ref: unknown): string | null {
  if (typeof ref !== "string") return null;
  const s = ref.trim().replace(/\s+/g, " ");
  if (s.length < INVOICE_MIN_LEN || s.length > INVOICE_MAX_LEN) return null;
  return s;
}
/** Clave para detectar factura duplicada del mismo proveedor: ignora mayúsculas y espacios repetidos ("fe  0012" ≡ "FE 0012"). */
export const invoiceKey = (ref: string) => ref.trim().replace(/\s+/g, " ").toUpperCase();

export interface SupplierInput {
  name: string;
  company?: string | null;
  phone?: string | null;
  email?: string | null;
}
export type SupplierError = "name" | "email" | "phone" | "company";
export const SUPPLIER_ERROR_MSG: Record<SupplierError, string> = {
  name: "El nombre del proveedor es obligatorio (2 a 80 caracteres).",
  company: "La empresa admite hasta 80 caracteres.",
  phone: "El teléfono solo admite números, espacios, + y guiones (7 a 20 caracteres).",
  email: "El correo no es válido.",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Normaliza un proveedor: nombre obligatorio, el resto opcional (vacío → null), email válido si viene. */
export function normalizeSupplier(
  input: SupplierInput,
): { ok: true; value: { name: string; company: string | null; phone: string | null; email: string | null } } | { ok: false; error: SupplierError } {
  const clean = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
  const name = clean(input.name);
  if (name.length < 2 || name.length > 80) return { ok: false, error: "name" };
  const company = clean(input.company);
  if (company.length > 80) return { ok: false, error: "company" };
  const phone = clean(input.phone);
  if (phone && (!/^\+?[\d\s-]+$/.test(phone) || phone.replace(/\D/g, "").length < 7 || phone.length > 20)) return { ok: false, error: "phone" };
  const email = clean(input.email).toLowerCase();
  if (email && (!EMAIL_RE.test(email) || email.length > 120)) return { ok: false, error: "email" };
  return { ok: true, value: { name, company: company || null, phone: phone || null, email: email || null } };
}
