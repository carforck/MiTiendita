/**
 * Gastos y pagos a proveedores hechos desde el mostrador. Reglas puras, sin E/S.
 * - Todo gasto/pago nace "pendiente" y el admin lo aprueba o lo rechaza (con nota).
 * - Rechazar no devuelve el dinero a la caja: ya salió físicamente; queda "a revisar".
 * - Un pago a proveedor NO mete mercancía al inventario (eso es el módulo Compras).
 */
import { MAX_SALE_CENTS, type Cents } from "./money";

export type ExpenseKind = "expense" | "supplier_payment";
export type ExpenseStatus = "pending" | "approved" | "rejected";
export type PaidFrom = "drawer" | "fund" | "other";

export const EXPENSE_CATEGORIES = [
  { id: "servicios", label: "Servicios públicos", icon: "zap", color: "amber" },
  { id: "arriendo", label: "Arriendo", icon: "house", color: "indigo" },
  { id: "transporte", label: "Transporte y domicilios", icon: "truck", color: "teal" },
  { id: "insumos", label: "Insumos (bolsas, aseo)", icon: "shopping-bag", color: "green" },
  { id: "personal", label: "Pagos a personal", icon: "hand-coins", color: "pink" },
  { id: "mantenimiento", label: "Mantenimiento", icon: "wrench", color: "gray" },
  { id: "imprevistos", label: "Imprevistos", icon: "triangle-alert", color: "red" },
  { id: "otro", label: "Otro", icon: "receipt", color: "blue" },
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]["id"];
/** Categoría fija de los pagos a proveedores (no se mezclan con los gastos de la tienda). */
export const SUPPLIER_CATEGORY = "proveedor";
export const SUPPLIER_LOOK = { label: "Pago a proveedor", icon: "factory", color: "purple" } as const;

export function categoryLook(kind: ExpenseKind, category: string): { label: string; icon: string; color: string } {
  if (kind === "supplier_payment") return SUPPLIER_LOOK;
  return EXPENSE_CATEGORIES.find((c) => c.id === category) ?? EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}
export const isExpenseCategory = (c: unknown): c is ExpenseCategory => EXPENSE_CATEGORIES.some((x) => x.id === c);

export const PAID_FROM_LABEL: Record<PaidFrom, string> = { drawer: "Caja (cajón)", fund: "Fondo aparte", other: "Transferencia u otro" };
export const STATUS_LABEL: Record<ExpenseStatus, string> = { pending: "Pendiente", approved: "Aprobado", rejected: "Rechazado — a revisar" };
export const KIND_LABEL: Record<ExpenseKind, string> = { expense: "Gasto", supplier_payment: "Pago a proveedor" };

export const DESCRIPTION_MIN = 3;
export const DESCRIPTION_MAX = 200;
export const SUPPLIER_NAME_MIN = 2;
export const SUPPLIER_NAME_MAX = 80;
export const INVOICE_REF_MAX = 40;
export const REVIEW_NOTE_MIN = 5;
export const REVIEW_NOTE_MAX = 255;
export const EXPENSE_MAX: Cents = MAX_SALE_CENTS;

export interface ExpenseInput {
  kind: ExpenseKind;
  category?: string | null;
  description?: string | null;
  amount: Cents;
  paidFrom: PaidFrom;
  supplierId?: number | null;
  supplierName?: string | null;
  invoiceRef?: string | null;
}
export interface ValidExpense {
  kind: ExpenseKind;
  category: string;
  description: string;
  amount: Cents;
  paidFrom: PaidFrom;
  supplierId: number | null;
  supplierName: string | null;
  invoiceRef: string | null;
}
export type ExpenseError = "invalid_kind" | "invalid_amount" | "invalid_description" | "invalid_category" | "invalid_paid_from" | "invalid_supplier" | "invalid_invoice";
export const EXPENSE_ERROR_MSG: Record<ExpenseError, string> = {
  invalid_kind: "Elige si es un gasto o un pago a proveedor.",
  invalid_amount: "El monto debe ser mayor que cero.",
  invalid_description: `La descripción debe tener entre ${DESCRIPTION_MIN} y ${DESCRIPTION_MAX} caracteres.`,
  invalid_category: "Elige una categoría válida.",
  invalid_paid_from: "Elige de dónde sale el dinero.",
  invalid_supplier: `Elige un proveedor o escribe su nombre (${SUPPLIER_NAME_MIN} a ${SUPPLIER_NAME_MAX} caracteres).`,
  invalid_invoice: `El número de factura o remisión admite hasta ${INVOICE_REF_MAX} caracteres.`,
};

const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "");

/** Valida y normaliza un gasto o pago. Para pagos a proveedor la descripción puede quedar vacía. */
export function validateExpense(input: ExpenseInput): { ok: true; value: ValidExpense } | { ok: false; error: ExpenseError } {
  if (input?.kind !== "expense" && input?.kind !== "supplier_payment") return { ok: false, error: "invalid_kind" };
  if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > EXPENSE_MAX) return { ok: false, error: "invalid_amount" };
  if (!["drawer", "fund", "other"].includes(input.paidFrom)) return { ok: false, error: "invalid_paid_from" };
  const invoiceRef = clean(input.invoiceRef) || null;
  if (invoiceRef && invoiceRef.length > INVOICE_REF_MAX) return { ok: false, error: "invalid_invoice" };
  let description = clean(input.description);

  if (input.kind === "expense") {
    if (!isExpenseCategory(input.category)) return { ok: false, error: "invalid_category" };
    if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) return { ok: false, error: "invalid_description" };
    return { ok: true, value: { kind: "expense", category: input.category, description, amount: input.amount, paidFrom: input.paidFrom, supplierId: null, supplierName: null, invoiceRef } };
  }

  const supplierId = input.supplierId ?? null;
  const supplierName = clean(input.supplierName) || null;
  if (supplierId !== null && (!Number.isInteger(supplierId) || supplierId <= 0)) return { ok: false, error: "invalid_supplier" };
  if (supplierId === null && (!supplierName || supplierName.length < SUPPLIER_NAME_MIN || supplierName.length > SUPPLIER_NAME_MAX)) return { ok: false, error: "invalid_supplier" };
  if (!description) description = "Pago de mercancía"; // la factura se muestra aparte
  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) return { ok: false, error: "invalid_description" };
  return { ok: true, value: { kind: "supplier_payment", category: SUPPLIER_CATEGORY, description, amount: input.amount, paidFrom: input.paidFrom, supplierId, supplierName: supplierId === null ? supplierName : null, invoiceRef } };
}

/** Nota de revisión: obligatoria (5–255) al rechazar; opcional (≤255) al aprobar. */
export function validReviewNote(decision: "approve" | "reject", note: string | null | undefined): boolean {
  const n = clean(note);
  if (decision === "reject") return n.length >= REVIEW_NOTE_MIN && n.length <= REVIEW_NOTE_MAX;
  return n.length <= REVIEW_NOTE_MAX;
}

/** ¿Se puede sacar `amount` del bolsillo? (no se paga más de lo que hay esperado en ese momento) */
export function canPayFrom(available: Cents, amount: Cents): boolean {
  return amount > 0 && amount <= available;
}

export const EXPENSE_FILTERS = [
  { id: "pendientes", label: "Pendientes", status: "pending" },
  { id: "aprobados", label: "Aprobados", status: "approved" },
  { id: "rechazados", label: "Rechazados", status: "rejected" },
  { id: "todos", label: "Todos", status: null },
] as const satisfies readonly { id: string; label: string; status: ExpenseStatus | null }[];
export type ExpenseFilter = (typeof EXPENSE_FILTERS)[number]["id"];
