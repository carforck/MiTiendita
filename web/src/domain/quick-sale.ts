import { MAX_SALE_CENTS, type Cents } from "./money";

/**
 * Venta rápida por monto: productos sin código (pan suelto, una bolsa, "lo del fiado").
 * Va como línea sin producto: no mueve stock ni kardex, pero sí cuenta en la venta, los reportes y la auditoría.
 */
export const QUICK_DEFAULT_NAME = "Varios";
export const QUICK_NAME_MAX = 40;

export interface QuickLineInput {
  description?: unknown;
  amount: unknown; // precio unitario en centavos
  quantity?: unknown;
  categoryId?: unknown;
}
export interface QuickLine {
  name: string;
  amount: Cents;
  quantity: number;
  categoryId: number | null;
}
export type QuickLineError = "monto" | "descripcion" | "cantidad" | "categoria";

export const QUICK_MSG: Record<QuickLineError, string> = {
  monto: "Escribe un monto mayor que cero para la venta rápida.",
  descripcion: `La descripción de la venta rápida admite hasta ${QUICK_NAME_MAX} letras, números y signos simples.`,
  cantidad: "La cantidad de la venta rápida no es válida.",
  categoria: "La categoría de la venta rápida no es válida.",
};

/** Valida y normaliza una línea de venta rápida (descripción vacía → "Varios"). */
export function validateQuickLine(input: QuickLineInput): { ok: true; line: QuickLine } | { ok: false; error: QuickLineError } {
  const amount = input.amount;
  // Pesos enteros: el monto en centavos debe ser múltiplo de 100
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0 || amount % 100 !== 0 || amount > MAX_SALE_CENTS) {
    return { ok: false, error: "monto" };
  }
  const raw = input.description ?? "";
  if (typeof raw !== "string") return { ok: false, error: "descripcion" };
  const name = raw.trim().replace(/\s+/g, " ") || QUICK_DEFAULT_NAME;
  if (name.length > QUICK_NAME_MAX || !/^[\p{L}\p{N} .,:;()#%&+\-/'"¿?¡!]+$/u.test(name)) return { ok: false, error: "descripcion" };
  const quantity = input.quantity ?? 1;
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) return { ok: false, error: "cantidad" };
  const cat = input.categoryId ?? null;
  if (cat !== null && (typeof cat !== "number" || !Number.isInteger(cat) || cat <= 0)) return { ok: false, error: "categoria" };
  return { ok: true, line: { name, amount, quantity, categoryId: cat as number | null } };
}
