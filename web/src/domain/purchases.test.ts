import { describe, expect, it } from "vitest";
import { toCents } from "./money";
import {
  PURCHASE_MAX_LINES, PURCHASE_MAX_QTY, PURCHASE_MAX_UNIT_COST, buildPurchase, costChanges, invoiceKey, normalizeInvoiceRef,
  normalizeSupplier, validQuantity, validUnitCost,
} from "./purchases";

const l = (productId: number, quantity: number, unitCost: number) => ({ productId, quantity, unitCost });

describe("R25 cantidad entera entre 1 y 1.000.000", () => {
  it.each([1, 12, PURCHASE_MAX_QTY])("%i válida", (q) => expect(validQuantity(q)).toBe(true));
  it.each([0, -1, 1.5, PURCHASE_MAX_QTY + 1, Number.NaN, "3"])("%s inválida", (q) => expect(validQuantity(q)).toBe(false));
  it("buildPurchase rechaza la cantidad inválida e indica el producto", () => {
    expect(buildPurchase([l(1, 0, 100)])).toEqual({ ok: false, error: "invalid_quantity", productId: 1 });
    expect(buildPurchase([l(2, 2.5, 100)])).toEqual({ ok: false, error: "invalid_quantity", productId: 2 });
  });
});

describe("R25 costo unitario 0 < costo ≤ 9.999.999,99", () => {
  it("límites exactos", () => {
    expect(validUnitCost(1)).toBe(true);
    expect(validUnitCost(PURCHASE_MAX_UNIT_COST)).toBe(true);
    expect(validUnitCost(0)).toBe(false);
    expect(validUnitCost(PURCHASE_MAX_UNIT_COST + 1)).toBe(false);
    expect(validUnitCost(-500)).toBe(false);
    expect(validUnitCost(10.5)).toBe(false); // céntimos enteros (R01)
  });
  it("entrada es-CO convertida con toCents", () => {
    expect(validUnitCost(toCents("9.999.999,99"))).toBe(true);
    expect(validUnitCost(toCents("10.000.000"))).toBe(false);
    expect(validUnitCost(toCents("0"))).toBe(false);
    expect(validUnitCost(toCents("2.450"))).toBe(true);
    expect(validUnitCost(toCents("abc"))).toBe(false);
  });
  it("buildPurchase rechaza costo cero", () => expect(buildPurchase([l(1, 1, 0)])).toEqual({ ok: false, error: "invalid_cost", productId: 1 }));
});

describe("R25 comprobante de 3 caracteres o más", () => {
  it("recorta y colapsa espacios", () => expect(normalizeInvoiceRef("  FE   0012 ")).toBe("FE 0012"));
  it.each(["", "  ", "F1", " a  ", null, 123])("%s inválido", (r) => expect(normalizeInvoiceRef(r)).toBeNull());
  it("acepta 3 caracteres exactos y rechaza más de 40", () => {
    expect(normalizeInvoiceRef("R-1")).toBe("R-1");
    expect(normalizeInvoiceRef("X".repeat(41))).toBeNull();
  });
  it("clave de duplicado ignora mayúsculas y espacios", () => expect(invoiceKey(" fe  0012")).toBe(invoiceKey("FE 0012")));
});

describe("H7 compra multi-producto: unión y total en el servidor", () => {
  it("calcula subtotales y total en céntimos", () => {
    const r = buildPurchase([l(1, 10, 2_450_00), l(2, 3, 5_333_33)]);
    expect(r).toEqual({
      ok: true,
      total: 24_500_00 + 15_999_99,
      lines: [{ productId: 1, quantity: 10, unitCost: 2_450_00, subtotal: 24_500_00 }, { productId: 2, quantity: 3, unitCost: 5_333_33, subtotal: 15_999_99 }],
    });
  });
  it("une productos repetidos con el mismo costo", () => {
    const r = buildPurchase([l(1, 4, 1_000_00), l(2, 1, 500_00), l(1, 6, 1_000_00)]);
    expect(r.ok && r.lines).toEqual([{ productId: 1, quantity: 10, unitCost: 1_000_00, subtotal: 10_000_00 }, { productId: 2, quantity: 1, unitCost: 500_00, subtotal: 500_00 }]);
  });
  it("rechaza el mismo producto con costos distintos", () => {
    expect(buildPurchase([l(1, 1, 1_000_00), l(1, 1, 1_100_00)])).toEqual({ ok: false, error: "cost_conflict", productId: 1 });
  });
  it("la unión no puede superar 1.000.000 unidades", () => {
    expect(buildPurchase([l(1, PURCHASE_MAX_QTY, 100), l(1, 1, 100)])).toEqual({ ok: false, error: "invalid_quantity", productId: 1 });
  });
  it("vacía, demasiadas líneas o producto inválido", () => {
    expect(buildPurchase([])).toEqual({ ok: false, error: "empty" });
    expect(buildPurchase(Array.from({ length: PURCHASE_MAX_LINES + 1 }, (_, i) => l(i + 1, 1, 100)))).toEqual({ ok: false, error: "too_many_lines" });
    expect(buildPurchase([l(0, 1, 100)])).toEqual({ ok: false, error: "invalid_product" });
    expect(buildPurchase([l(1.5, 1, 100)])).toEqual({ ok: false, error: "invalid_product" });
  });
  it("el máximo por línea cabe en un entero seguro", () => {
    const r = buildPurchase([l(1, PURCHASE_MAX_QTY, PURCHASE_MAX_UNIT_COST)]);
    expect(r.ok && r.total).toBe(PURCHASE_MAX_QTY * PURCHASE_MAX_UNIT_COST);
  });
  it("total que desborda el entero seguro se rechaza", () => {
    const many = Array.from({ length: 10 }, (_, i) => l(i + 1, PURCHASE_MAX_QTY, PURCHASE_MAX_UNIT_COST));
    expect(buildPurchase(many)).toEqual({ ok: false, error: "total_excede" });
  });
  it("no muta la entrada", () => {
    const input = [l(1, 2, 100), l(1, 3, 100)];
    buildPurchase(input);
    expect(input[0].quantity).toBe(2);
  });
});

describe("H5 último costo de compra", () => {
  it("lista solo los productos cuyo costo cambia", () => {
    const current = new Map([[1, 2_300_00], [2, 5_200_00]]);
    expect(costChanges([l(1, 5, 2_450_00), l(2, 1, 5_200_00)], current)).toEqual([{ productId: 1, before: 2_300_00, after: 2_450_00 }]);
  });
  it("también registra bajadas de costo", () => {
    expect(costChanges([l(3, 1, 900_00)], new Map([[3, 1_000_00]]))).toEqual([{ productId: 3, before: 1_000_00, after: 900_00 }]);
  });
});

describe("Proveedor", () => {
  it("nombre obligatorio, opcionales vacíos → null", () => {
    expect(normalizeSupplier({ name: "  Lácteos  del Valle ", company: " ", phone: "", email: "" })).toEqual({
      ok: true, value: { name: "Lácteos del Valle", company: null, phone: null, email: null },
    });
    expect(normalizeSupplier({ name: " " })).toEqual({ ok: false, error: "name" });
  });
  it("email válido opcional (se guarda en minúsculas)", () => {
    expect(normalizeSupplier({ name: "Postobón", email: "Pedidos@Postobon.com.co" })).toMatchObject({ ok: true, value: { email: "pedidos@postobon.com.co" } });
    expect(normalizeSupplier({ name: "Postobón", email: "pedidos@postobon" })).toEqual({ ok: false, error: "email" });
    expect(normalizeSupplier({ name: "Postobón", email: "a b@x.co" })).toEqual({ ok: false, error: "email" });
  });
  it("teléfono", () => {
    expect(normalizeSupplier({ name: "Bimbo", phone: "+57 604 444 1234" }).ok).toBe(true);
    expect(normalizeSupplier({ name: "Bimbo", phone: "12ab" })).toEqual({ ok: false, error: "phone" });
    expect(normalizeSupplier({ name: "Bimbo", phone: "123" })).toEqual({ ok: false, error: "phone" });
  });
});
