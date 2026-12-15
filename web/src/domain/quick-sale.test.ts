import { describe, expect, it } from "vitest";
import { QUICK_DEFAULT_NAME, validateQuickLine } from "./quick-sale";
import { priceCart } from "./pricing";
import { findShortages } from "./stock";
import { computeReturn } from "./returns";
import { MAX_SALE_CENTS } from "./money";

describe("venta rápida por monto", () => {
  it("sin descripción queda como «Varios», cantidad 1 y sin categoría", () => {
    expect(validateQuickLine({ amount: 5_000_00 })).toEqual({ ok: true, line: { name: QUICK_DEFAULT_NAME, amount: 5_000_00, quantity: 1, categoryId: null } });
    expect(validateQuickLine({ description: "   ", amount: 100 })).toMatchObject({ ok: true, line: { name: "Varios" } });
  });
  it("limpia la descripción y acepta categoría", () => {
    expect(validateQuickLine({ description: "  Pan   del día ", amount: 2_500_00, categoryId: 6, quantity: 2 }))
      .toEqual({ ok: true, line: { name: "Pan del día", amount: 2_500_00, quantity: 2, categoryId: 6 } });
  });
  it("rechaza montos no válidos (cero, negativos, centavos, decimales, texto, exceso)", () => {
    for (const amount of [0, -100, 150, 12.5, "5000", MAX_SALE_CENTS + 100, null]) {
      expect(validateQuickLine({ amount })).toEqual({ ok: false, error: "monto" });
    }
  });
  it("rechaza descripciones largas o con caracteres raros, cantidades y categorías inválidas", () => {
    expect(validateQuickLine({ amount: 100, description: "x".repeat(41) })).toEqual({ ok: false, error: "descripcion" });
    expect(validateQuickLine({ amount: 100, description: "<script>" })).toEqual({ ok: false, error: "descripcion" });
    expect(validateQuickLine({ amount: 100, description: 5 })).toEqual({ ok: false, error: "descripcion" });
    expect(validateQuickLine({ amount: 100, quantity: 0 })).toEqual({ ok: false, error: "cantidad" });
    expect(validateQuickLine({ amount: 100, quantity: 1.5 })).toEqual({ ok: false, error: "cantidad" });
    expect(validateQuickLine({ amount: 100, categoryId: -1 })).toEqual({ ok: false, error: "categoria" });
    expect(validateQuickLine({ amount: 100, categoryId: "3" })).toEqual({ ok: false, error: "categoria" });
  });
  it("en el carrito: no se fusiona con otras líneas rápidas, no tiene costo y reparte el descuento", () => {
    const r = priceCart([
      { productId: 1, name: "Arroz", quantity: 1, unitPrice: 4_000_00, unitCost: 3_000_00, taxRate: 0 },
      { productId: null, name: "Varios", quantity: 1, unitPrice: 2_000_00, unitCost: 0, taxRate: 0, categoryId: null },
      { productId: null, name: "Pan", quantity: 2, unitPrice: 1_000_00, unitCost: 0, taxRate: 0, categoryId: 6 },
    ], 800_00);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cart.lines).toHaveLength(3);
    expect(r.cart.total).toBe(8_000_00 - 800_00);
    expect(r.cart.cost).toBe(3_000_00);
    expect(r.cart.lines.map((l) => l.categoryId)).toEqual([null, null, 6]);
    expect(r.cart.lines.reduce((s, l) => s + l.discount, 0)).toBe(800_00);
  });
  it("una venta solo con líneas rápidas es válida", () => {
    const r = priceCart([{ productId: null, name: "Varios", quantity: 1, unitPrice: 3_000_00, unitCost: 0, taxRate: 0 }]);
    expect(r).toMatchObject({ ok: true, cart: { total: 3_000_00 } });
  });
  it("no pide stock ni devuelve inventario", () => {
    expect(findShortages([{ productId: null, name: "Varios", quantity: 5 }], new Map())).toEqual([]);
    const ret = computeReturn([{ lineId: 9, productId: null, quantity: 1, net: 2_000_00, returnedQty: 0, returnedAmount: 0 }], [{ lineId: 9, quantity: 1 }]);
    expect(ret).toEqual({ ok: true, items: [{ lineId: 9, productId: null, quantity: 1, amount: 2_000_00 }], total: 2_000_00 });
  });
});
