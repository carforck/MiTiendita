import { describe, expect, it } from "vitest";
import { addBill, COP_BILLS, fillExact, roomFor, tenderSummary } from "./tender";
import { heldOf, holdCart, HELD_MAX, parseHeld, takeHeld } from "./held-carts";

const CASH = 1, CARD = 2, TRANSFER = 5;
const isCash = (id: number) => id === CASH;

describe("billetes del cobro", () => {
  it("son los billetes colombianos de 2.000 a 100.000", () => {
    expect(COP_BILLS.map((c) => c / 100)).toEqual([2000, 5000, 10000, 20000, 50000, 100000]);
  });
  it("suman al método elegido en vez de reemplazarlo", () => {
    let t = addBill({}, CASH, 20_000_00, { cash: true, due: 23_500_00 });
    t = addBill(t, CASH, 5_000_00, { cash: true, due: 23_500_00 });
    expect(t).toEqual({ [CASH]: 25_000_00 });
    expect(tenderSummary(t, 23_500_00, isCash)).toMatchObject({ paid: 25_000_00, change: 1_500_00, missing: 0, ready: true });
  });
  it("no borran un pago mixto", () => {
    const mixed = { [TRANSFER]: 10_000_00 };
    const t = addBill(mixed, CASH, 10_000_00, { cash: true, due: 18_000_00 });
    expect(t).toEqual({ [TRANSFER]: 10_000_00, [CASH]: 10_000_00 });
    expect(tenderSummary(t, 18_000_00, isCash)).toMatchObject({ change: 2_000_00, ready: true });
  });
  it("en datáfono o transferencia no pasan de lo que falta (solo el efectivo da vuelto)", () => {
    const t = addBill({ [CASH]: 5_000_00 }, CARD, 50_000_00, { cash: false, due: 12_000_00 });
    expect(t[CARD]).toBe(7_000_00);
    expect(tenderSummary(t, 12_000_00, isCash)).toMatchObject({ overNonCash: false, ready: true, change: 0 });
  });
  it("ignora billetes inválidos", () => {
    const t = { [CASH]: 1_000_00 };
    expect(addBill(t, CASH, 0, { cash: true, due: 5 })).toBe(t);
    expect(addBill(t, CASH, -2_000_00, { cash: true, due: 5 })).toBe(t);
  });
});

describe("Exacto y resumen", () => {
  it("Exacto completa lo que falta con el método elegido, sin tocar los demás", () => {
    expect(fillExact({ [CASH]: 10_000_00 }, TRANSFER, 25_000_00)).toEqual({ [CASH]: 10_000_00, [TRANSFER]: 15_000_00 });
    expect(fillExact({}, CASH, 7_300_00)).toEqual({ [CASH]: 7_300_00 });
  });
  it("Exacto no baja lo ya digitado", () => {
    const t = { [CASH]: 50_000_00 };
    expect(fillExact(t, CASH, 20_000_00)).toBe(t);
  });
  it("roomFor descuenta lo que traen los otros métodos", () => {
    expect(roomFor({ [CASH]: 3_000_00, [CARD]: 2_000_00 }, CARD, 10_000_00)).toBe(7_000_00);
    expect(roomFor({ [CASH]: 30_000_00 }, CARD, 10_000_00)).toBe(0);
  });
  it("avisa cuánto falta y detecta exceso en métodos sin vuelto", () => {
    expect(tenderSummary({ [CASH]: 5_000_00 }, 8_000_00, isCash)).toMatchObject({ missing: 3_000_00, ready: false });
    expect(tenderSummary({ [CARD]: 9_000_00 }, 8_000_00, isCash)).toMatchObject({ overNonCash: true, ready: false });
  });
});

describe("ventas en espera", () => {
  const cart = (id: string, owner = "Carlos", at = 1) => ({ id, owner, lines: [{ productId: 1, quantity: 2 }], customerId: null, at });
  it("aparta varias y cada cajero ve solo las suyas", () => {
    let all = parseHeld<{ productId: number; quantity: number }>(null);
    for (const c of [cart("a", "Carlos", 2), cart("b", "Ana"), cart("c", "Carlos", 1)]) {
      const r = holdCart(all, c);
      if (!r.ok) throw new Error(r.error);
      all = r.all;
    }
    expect(heldOf(all, "Carlos").map((h) => h.id)).toEqual(["c", "a"]);
    expect(takeHeld(all, "b", "Carlos").cart).toBeNull();
    const t = takeHeld(all, "a", "Carlos");
    expect(t.cart?.id).toBe("a");
    expect(t.all.map((h) => h.id)).toEqual(["b", "c"]);
  });
  it("no aparta un carrito vacío ni pasa del máximo", () => {
    expect(holdCart([], { ...cart("x"), lines: [] })).toEqual({ ok: false, error: "vacio" });
    const full = Array.from({ length: HELD_MAX }, (_, i) => cart(String(i)));
    expect(holdCart(full, cart("nuevo"))).toEqual({ ok: false, error: "maximo" });
    expect(holdCart(full, cart("nuevo", "Ana")).ok).toBe(true);
  });
  it("tolera datos dañados en el almacenamiento", () => {
    expect(parseHeld("{malo")).toEqual([]);
    expect(parseHeld('{"a":1}')).toEqual([]);
    expect(parseHeld('[{"id":"a"},null]')).toEqual([]);
  });
});
