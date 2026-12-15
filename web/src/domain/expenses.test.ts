import { describe, expect, it } from "vitest";
import { canPayFrom, categoryLook, EXPENSE_CATEGORIES, validateExpense, validReviewNote } from "./expenses";
import { closeDouble, closeText, expectedByPocket, expectedCash, sessionBreakdown } from "./cash";
import { can } from "./permissions";
import { formatMoney } from "./money";

const base = { kind: "expense" as const, category: "insumos", description: "Bolsas plásticas", amount: 12_000_00, paidFrom: "drawer" as const };

describe("Validación de gastos y pagos", () => {
  it("acepta un gasto válido y normaliza espacios", () => {
    const r = validateExpense({ ...base, description: "  Bolsas   plásticas " });
    expect(r).toEqual({ ok: true, value: { ...base, description: "Bolsas plásticas", supplierId: null, supplierName: null, invoiceRef: null } });
  });
  it("monto > 0, entero y con tope", () => {
    expect(validateExpense({ ...base, amount: 0 })).toEqual({ ok: false, error: "invalid_amount" });
    expect(validateExpense({ ...base, amount: -5 })).toEqual({ ok: false, error: "invalid_amount" });
    expect(validateExpense({ ...base, amount: 1.5 })).toEqual({ ok: false, error: "invalid_amount" });
    expect(validateExpense({ ...base, amount: Number.MAX_SAFE_INTEGER })).toEqual({ ok: false, error: "invalid_amount" });
  });
  it("descripción 3–200", () => {
    expect(validateExpense({ ...base, description: "ab" })).toEqual({ ok: false, error: "invalid_description" });
    expect(validateExpense({ ...base, description: "x".repeat(201) })).toEqual({ ok: false, error: "invalid_description" });
    expect(validateExpense({ ...base, description: "abc" }).ok).toBe(true);
    expect(validateExpense({ ...base, description: "x".repeat(200) }).ok).toBe(true);
  });
  it("categoría y origen válidos", () => {
    expect(validateExpense({ ...base, category: "lujos" })).toEqual({ ok: false, error: "invalid_category" });
    expect(validateExpense({ ...base, category: null })).toEqual({ ok: false, error: "invalid_category" });
    expect(validateExpense({ ...base, paidFrom: "bolsillo" as never })).toEqual({ ok: false, error: "invalid_paid_from" });
    for (const c of EXPENSE_CATEGORIES) expect(validateExpense({ ...base, category: c.id }).ok).toBe(true);
    expect(validateExpense({ ...base, kind: "regalo" as never })).toEqual({ ok: false, error: "invalid_kind" });
  });
  it("pago a proveedor: de la tabla o con nombre libre; descripción por defecto", () => {
    const pay = { kind: "supplier_payment" as const, amount: 45_000_00, paidFrom: "fund" as const };
    const a = validateExpense({ ...pay, supplierId: 2, invoiceRef: " R-881 " });
    expect(a).toEqual({ ok: true, value: { ...pay, category: "proveedor", description: "Pago de mercancía", supplierId: 2, supplierName: null, invoiceRef: "R-881" } });
    const b = validateExpense({ ...pay, supplierName: "Panadería El Trigal" });
    expect(b.ok && b.value.supplierName).toBe("Panadería El Trigal");
    expect(b.ok && b.value.description).toBe("Pago de mercancía");
    expect(validateExpense({ ...pay })).toEqual({ ok: false, error: "invalid_supplier" });
    expect(validateExpense({ ...pay, supplierName: "x" })).toEqual({ ok: false, error: "invalid_supplier" });
    expect(validateExpense({ ...pay, supplierId: -1 })).toEqual({ ok: false, error: "invalid_supplier" });
    expect(validateExpense({ ...pay, supplierId: 1, invoiceRef: "x".repeat(41) })).toEqual({ ok: false, error: "invalid_invoice" });
  });
  it("nota de revisión: obligatoria 5–255 al rechazar, opcional al aprobar", () => {
    expect(validReviewNote("reject", "")).toBe(false);
    expect(validReviewNote("reject", "nop")).toBe(false);
    expect(validReviewNote("reject", "No hay factura")).toBe(true);
    expect(validReviewNote("reject", "x".repeat(256))).toBe(false);
    expect(validReviewNote("approve", "")).toBe(true);
    expect(validReviewNote("approve", "x".repeat(256))).toBe(false);
  });
  it("disponible del bolsillo y apariencia por categoría", () => {
    expect(canPayFrom(10_000_00, 10_000_00)).toBe(true);
    expect(canPayFrom(10_000_00, 10_000_01)).toBe(false);
    expect(canPayFrom(10_000_00, 0)).toBe(false);
    expect(categoryLook("supplier_payment", "proveedor").label).toBe("Pago a proveedor");
    expect(categoryLook("expense", "arriendo").label).toBe("Arriendo");
    expect(categoryLook("expense", "desconocida").label).toBe("Otro");
  });
});

describe("Arqueo por bolsillo (cajón y fondo aparte)", () => {
  const moves = [
    { type: "opening" as const, amount: 100_000_00 }, // movimiento viejo, sin bolsillo → cajón
    { type: "opening" as const, amount: 200_000_00, pocket: "fund" as const },
    { type: "sale" as const, amount: 80_000_00, pocket: "drawer" as const },
    { type: "expense" as const, amount: 12_000_00, pocket: "drawer" as const, expenseKind: "expense" as const },
    { type: "expense" as const, amount: 30_000_00, pocket: "drawer" as const, expenseKind: "supplier_payment" as const },
    { type: "expense" as const, amount: 150_000_00, pocket: "fund" as const, expenseKind: "supplier_payment" as const },
    { type: "cash_out" as const, amount: 5_000_00 },
  ];
  it("esperado por bolsillo sin romper el cálculo de antes", () => {
    expect(expectedCash(moves)).toBe(133_000_00);
    expect(expectedByPocket(moves)).toEqual({ drawer: 133_000_00, fund: 50_000_00 });
  });
  it("desglose del turno", () => {
    const b = sessionBreakdown(moves);
    expect(b.drawer).toEqual({ opening: 100_000_00, sales: 80_000_00, creditPayments: 0, refunds: 0, cashIn: 0, cashOut: 5_000_00, expenses: 12_000_00, supplierPayments: 30_000_00, expected: 133_000_00 });
    expect(b.fund).toEqual({ opening: 200_000_00, paid: 150_000_00, expected: 50_000_00 });
  });
  it("cierre doble", () => {
    const r = closeDouble({ drawer: 133_000_00, fund: 50_000_00 }, { drawer: 132_000_00, fund: 50_000_00 }, true);
    expect(r.drawer).toEqual({ expected: 133_000_00, counted: 132_000_00, difference: -1_000_00, status: "faltante" });
    expect(r.fund).toEqual({ expected: 50_000_00, counted: 50_000_00, difference: 0, status: "cuadra" });
    expect(closeDouble({ drawer: 10, fund: 0 }, { drawer: 12 }, false)).toEqual({ drawer: { expected: 10, counted: 12, difference: 2, status: "sobrante" }, fund: null });
    expect(closeText(r.drawer, formatMoney)).toMatch(/^faltante de \$\s?1\.000$/);
    expect(closeText(r.fund!, formatMoney)).toBe("cuadra");
  });
});

describe("Permisos de gastos", () => {
  it("cajero registra pero no revisa; admin hace ambas; comprador ninguna", () => {
    expect(can("cajero", "expense.create")).toBe(true);
    expect(can("cajero", "expense.review")).toBe(false);
    expect(can("admin", "expense.create")).toBe(true);
    expect(can("admin", "expense.review")).toBe(true);
    expect(can("comprador", "expense.create")).toBe(false);
    expect(can("comprador", "expense.review")).toBe(false);
  });
});
