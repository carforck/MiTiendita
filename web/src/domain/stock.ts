/** Stock nunca negativo (R11/R13). Todo cambio es relativo y queda en kardex con antes/después. */
export type StockMovementType = "sale" | "sale_void" | "return" | "purchase" | "adjust_in" | "adjust_out" | "initial";

export function applyStockDelta(current: number, delta: number): { ok: true; after: number } | { ok: false; available: number } {
  if (!Number.isInteger(delta)) return { ok: false, available: current };
  const after = current + delta;
  return after < 0 ? { ok: false, available: current } : { ok: true, after };
}

/** Verifica que todas las líneas alcancen; devuelve las que no (corrige el error genérico del legado). */
export function findShortages(
  lines: { productId: number | null; name: string; quantity: number }[],
  stockById: Map<number, number>,
): { productId: number; name: string; requested: number; available: number }[] {
  // La venta rápida (sin producto) no maneja inventario
  return lines
    .filter((l): l is typeof l & { productId: number } => l.productId !== null && (stockById.get(l.productId) ?? 0) < l.quantity)
    .map((l) => ({ productId: l.productId, name: l.name, requested: l.quantity, available: stockById.get(l.productId) ?? 0 }));
}
