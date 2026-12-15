import type { Cents } from "./money";

export interface SoldLine {
  lineId: number;
  productId: number | null; // null = venta rápida (no vuelve al inventario)
  quantity: number;
  net: Cents; // neto congelado de la línea (tras descuentos)
  returnedQty: number;
  returnedAmount: Cents;
}
export type ReturnError = "empty" | "invalid_quantity" | "exceeds_pending" | "unknown_line";

/**
 * Calcula el reembolso por línea con el neto congelado (corrige el precio promedio del legado, R09/R14).
 * La última unidad pendiente de una línea devuelve exactamente el neto restante: sin céntimos perdidos.
 */
export function computeReturn(
  lines: SoldLine[],
  request: { lineId: number; quantity: number }[],
): { ok: true; items: { lineId: number; productId: number | null; quantity: number; amount: Cents }[]; total: Cents } | { ok: false; error: ReturnError } {
  const byId = new Map(lines.map((l) => [l.lineId, l]));
  const items: { lineId: number; productId: number | null; quantity: number; amount: Cents }[] = [];
  for (const r of request) {
    if (r.quantity === 0) continue;
    if (!Number.isInteger(r.quantity) || r.quantity < 0) return { ok: false, error: "invalid_quantity" };
    const l = byId.get(r.lineId);
    if (!l) return { ok: false, error: "unknown_line" };
    const pending = l.quantity - l.returnedQty;
    if (r.quantity > pending) return { ok: false, error: "exceeds_pending" };
    const amount =
      r.quantity === pending ? l.net - l.returnedAmount : Math.round((l.net * r.quantity) / l.quantity);
    items.push({ lineId: l.lineId, productId: l.productId, quantity: r.quantity, amount });
  }
  if (items.length === 0) return { ok: false, error: "empty" };
  return { ok: true, items, total: items.reduce((s, i) => s + i.amount, 0) };
}

export const RETURN_REASON_MIN = 10;
export const RETURN_REASON_MAX = 255;
export function validReason(reason: string): boolean {
  const t = reason.trim();
  return t.length >= RETURN_REASON_MIN && t.length <= RETURN_REASON_MAX;
}
