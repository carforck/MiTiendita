import { type Cents, MAX_SALE_CENTS, mulDivRound } from "./money";

export interface CartLineInput {
  productId: number | null; // null = venta rápida por monto (sin producto; nunca se fusiona con otra línea)
  name: string;
  quantity: number; // entero ≥ 1
  unitPrice: Cents; // precio de venta vigente (IVA incluido), leído del servidor (R02)
  unitCost: Cents; // costo vigente: se congela para margen real
  taxRate: number; // % IVA incluido en el precio (0, 5, 19)
  discount?: Cents; // descuento de la línea (monto total, no unitario)
  categoryId?: number | null; // solo venta rápida: categoría elegida por el cajero
}

export interface PricedLine extends Required<CartLineInput> {
  gross: Cents; // quantity × unitPrice
  net: Cents; // gross − discount − parte del descuento global
  tax: Cents; // IVA contenido en net
  cost: Cents; // quantity × unitCost
}

export interface PricedCart {
  lines: PricedLine[];
  subtotal: Cents; // Σ gross
  discount: Cents; // Σ descuentos de línea + descuento global
  tax: Cents;
  total: Cents; // lo que paga el cliente
  cost: Cents;
}

export type PricingError = "empty_cart" | "invalid_quantity" | "invalid_discount" | "total_cero" | "total_excede";

/**
 * Calcula el carrito en el servidor (R02/R03). El descuento global se prorratea entre líneas
 * (método de mayor residuo) para que el IVA y las devoluciones usen el neto real de cada línea.
 */
export function priceCart(
  input: CartLineInput[],
  orderDiscount: Cents = 0,
): { ok: true; cart: PricedCart } | { ok: false; error: PricingError } {
  if (input.length === 0) return { ok: false, error: "empty_cart" };
  const merged = new Map<number | string, Required<CartLineInput>>();
  for (const [i, l] of input.entries()) {
    if (!Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > 100_000) return { ok: false, error: "invalid_quantity" };
    const d = l.discount ?? 0;
    if (!Number.isInteger(d) || d < 0) return { ok: false, error: "invalid_discount" };
    const key = l.productId ?? `rapida-${i}`;
    const prev = merged.get(key);
    if (prev) {
      prev.quantity += l.quantity;
      prev.discount += d;
    } else merged.set(key, { ...l, discount: d, categoryId: l.categoryId ?? null });
  }
  const lines = [...merged.values()].map((l) => {
    const gross = l.quantity * l.unitPrice;
    return { ...l, gross, afterLine: gross - l.discount };
  });
  if (lines.some((l) => l.afterLine < 0)) return { ok: false, error: "invalid_discount" };
  const base = lines.reduce((s, l) => s + l.afterLine, 0);
  if (!Number.isInteger(orderDiscount) || orderDiscount < 0 || orderDiscount > base) return { ok: false, error: "invalid_discount" };

  // Prorrateo del descuento global por mayor residuo
  const shares = lines.map((l) => (base === 0 ? 0 : Math.floor((orderDiscount * l.afterLine) / base)));
  let rest = orderDiscount - shares.reduce((a, b) => a + b, 0);
  const order = lines
    .map((l, i) => ({ i, r: base === 0 ? 0 : (orderDiscount * l.afterLine) % base }))
    .sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (rest <= 0) break;
    shares[i]++;
    rest--;
  }

  const priced: PricedLine[] = lines.map((l, i) => {
    const net = l.afterLine - shares[i];
    return {
      productId: l.productId,
      name: l.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      unitCost: l.unitCost,
      taxRate: l.taxRate,
      categoryId: l.categoryId,
      discount: l.discount + shares[i],
      gross: l.gross,
      net,
      tax: l.taxRate > 0 ? mulDivRound(net, l.taxRate, 100 + l.taxRate) : 0,
      cost: l.quantity * l.unitCost,
    };
  });
  const total = priced.reduce((s, l) => s + l.net, 0);
  if (total === 0) return { ok: false, error: "total_cero" };
  if (total > MAX_SALE_CENTS) return { ok: false, error: "total_excede" };
  return {
    ok: true,
    cart: {
      lines: priced,
      subtotal: priced.reduce((s, l) => s + l.gross, 0),
      discount: priced.reduce((s, l) => s + l.discount, 0),
      tax: priced.reduce((s, l) => s + l.tax, 0),
      total,
      cost: priced.reduce((s, l) => s + l.cost, 0),
    },
  };
}
