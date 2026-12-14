import { describe, expect, it } from "vitest";
import { toCents, MAX_SALE_CENTS } from "./money";
import { priceCart, type CartLineInput } from "./pricing";
import { settlePayments, type PaymentMethodInfo } from "./payments";
import { applyStockDelta, findShortages } from "./stock";
import { computeReturn, validReason } from "./returns";
import { expectedCash, closeResult } from "./cash";
import { can } from "./permissions";

const line = (o: Partial<CartLineInput> = {}): CartLineInput => ({
  productId: 1, name: "Arroz", quantity: 1, unitPrice: 5_000_00, unitCost: 3_000_00, taxRate: 0, ...o,
});
const methods: PaymentMethodInfo[] = [
  { id: 1, kind: "cash", active: true },
  { id: 2, kind: "other", active: true },
  { id: 3, kind: "other", active: false },
];

describe("R01 dinero en céntimos", () => {
  it.each([
    ["12500", 12_500_00], ["12.500", 12_500_00], ["1.000.000", 1_000_000_00], ["12.500,50", 12_500_50],
    ["12,5", 12_50], ["12.50", 12_50], ["1,000", 1_000_00], ["0.005", 1], ["0.004", 0], ["$ 2.000", 2_000_00],
  ])("%s → %i", (s, c) => expect(toCents(s)).toBe(c));
  it.each(["-5", "abc", "", "1.2.3,4,5"])("%s inválido", (s) => expect(toCents(s)).toBeNull());
});

describe("R02/R03 total calculado en servidor", () => {
  it("suma y une líneas del mismo producto", () => {
    const r = priceCart([line({ quantity: 2 }), line({ quantity: 1 })]);
    expect(r.ok && r.cart.lines.length).toBe(1);
    expect(r.ok && r.cart.total).toBe(15_000_00);
    expect(r.ok && r.cart.cost).toBe(9_000_00);
  });
  it("total cero y exceso", () => {
    expect(priceCart([])).toEqual({ ok: false, error: "empty_cart" });
    expect(priceCart([line({ unitPrice: 0 })])).toEqual({ ok: false, error: "total_cero" });
    expect(priceCart([line({ unitPrice: MAX_SALE_CENTS + 1 })])).toEqual({ ok: false, error: "total_excede" });
  });
  it("cantidad inválida", () => {
    expect(priceCart([line({ quantity: 0 })]).ok).toBe(false);
    expect(priceCart([line({ quantity: 1.5 })]).ok).toBe(false);
  });
  it("descuento global se prorratea sin perder céntimos e IVA incluido sobre el neto", () => {
    const r = priceCart([line({ productId: 1, unitPrice: 100 }), line({ productId: 2, unitPrice: 200, taxRate: 19 })], 100);
    if (!r.ok) throw new Error();
    expect(r.cart.total).toBe(200);
    expect(r.cart.discount).toBe(100);
    expect(r.cart.lines.map((l) => l.net)).toEqual([67, 133]);
    expect(r.cart.tax).toBe(Math.round((133 * 19) / 119));
  });
  it("descuento mayor que la línea es inválido", () => {
    expect(priceCart([line({ discount: 6_000_00 })])).toEqual({ ok: false, error: "invalid_discount" });
  });
});

describe("R04–R08 cobro", () => {
  it("sin métodos activos", () => {
    expect(settlePayments(100, [{ methodId: 1, amount: 100 }], [{ id: 1, kind: "cash", active: false }]))
      .toEqual({ ok: false, error: { code: "sin_metodos" } });
  });
  it("método inactivo o monto ≤ 0", () => {
    expect(settlePayments(100, [{ methodId: 3, amount: 100 }], methods).ok).toBe(false);
    expect(settlePayments(100, [{ methodId: 1, amount: 0 }], methods).ok).toBe(false);
    expect(settlePayments(100, [], methods).ok).toBe(false);
  });
  it("faltante informa cuánto", () => {
    expect(settlePayments(1000, [{ methodId: 1, amount: 400 }, { methodId: 2, amount: 100 }], methods))
      .toEqual({ ok: false, error: { code: "faltante", missing: 500 } });
  });
  it("exceso sin efectivo / vuelto mayor al efectivo", () => {
    expect(settlePayments(1000, [{ methodId: 2, amount: 1200 }], methods))
      .toEqual({ ok: false, error: { code: "exceso_sin_efectivo" } });
    expect(settlePayments(1000, [{ methodId: 2, amount: 1100 }, { methodId: 1, amount: 50 }], methods))
      .toEqual({ ok: false, error: { code: "vuelto_excede_efectivo" } });
  });
  it("mixto con vuelto: lo aplicado en caja descuenta el vuelto", () => {
    const r = settlePayments(17_000_00, [{ methodId: 2, amount: 10_000_00 }, { methodId: 1, amount: 5_000_00 }, { methodId: 1, amount: 5_000_00 }], methods);
    expect(r).toMatchObject({ ok: true, change: 3_000_00, cashApplied: 7_000_00 });
    if (r.ok) expect(r.payments.reduce((s, p) => s + p.applied, 0)).toBe(17_000_00);
  });
});

describe("R11/R13 stock nunca negativo", () => {
  it("delta", () => {
    expect(applyStockDelta(5, -5)).toEqual({ ok: true, after: 0 });
    expect(applyStockDelta(5, -6)).toEqual({ ok: false, available: 5 });
  });
  it("faltantes nombran el producto", () => {
    expect(findShortages([{ productId: 1, name: "Arroz", quantity: 3 }], new Map([[1, 2]])))
      .toEqual([{ productId: 1, name: "Arroz", requested: 3, available: 2 }]);
  });
});

describe("R09/R14 devoluciones con neto congelado", () => {
  const sold = [{ lineId: 1, productId: 1, quantity: 3, net: 1000, returnedQty: 0, returnedAmount: 0 }];
  it("parcial y luego el resto cuadra exacto", () => {
    const a = computeReturn(sold, [{ lineId: 1, quantity: 1 }]);
    expect(a).toMatchObject({ ok: true, total: 333 });
    const b = computeReturn([{ ...sold[0], returnedQty: 1, returnedAmount: 333 }], [{ lineId: 1, quantity: 2 }]);
    expect(b).toMatchObject({ ok: true, total: 667 });
  });
  it("no más de lo pendiente", () => {
    expect(computeReturn(sold, [{ lineId: 1, quantity: 4 }])).toEqual({ ok: false, error: "exceeds_pending" });
    expect(computeReturn(sold, [{ lineId: 1, quantity: 0 }])).toEqual({ ok: false, error: "empty" });
  });
  it("R26 motivo 10–255", () => {
    expect(validReason("corto")).toBe(false);
    expect(validReason("Producto vencido al abrir")).toBe(true);
  });
});

describe("Caja y arqueo", () => {
  it("esperado y diferencia", () => {
    const exp = expectedCash([
      { type: "opening", amount: 100_000_00 }, { type: "sale", amount: 50_000_00 },
      { type: "refund", amount: 5_000_00 }, { type: "cash_out", amount: 20_000_00 },
    ]);
    expect(exp).toBe(125_000_00);
    expect(closeResult(exp, 124_000_00)).toEqual({ difference: -1_000_00, status: "faltante" });
    expect(closeResult(exp, exp).status).toBe("cuadra");
  });
});

describe("Permisos", () => {
  it("cajero vende pero no anula, no devuelve, no ve todo", () => {
    expect(can("cajero", "sale.create")).toBe(true);
    expect(can("cajero", "sale.void")).toBe(false);
    expect(can("cajero", "return.create")).toBe(false);
    expect(can("cajero", "sale.view_all")).toBe(false);
    expect(can("admin", "audit.view")).toBe(true);
  });
});
