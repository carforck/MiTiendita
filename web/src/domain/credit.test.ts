import { describe, expect, it } from "vitest";
import {
  applyMove, availableCredit, checkCredit, checkPayment, collectMessage, creditErrorMessage, creditRelief, debtAge, ledgerBalance,
  oldestOpenCharge, splitCredit, validateCreditLimit, waLink,
} from "./credit";
import { settleSale } from "./payments";
import { expectedCash, sessionBreakdown } from "./cash";

const $ = (pesos: number) => pesos * 100;
const CASH = 1, CARD = 2;
const methods = [
  { id: CASH, kind: "cash" as const, active: true },
  { id: CARD, kind: "other" as const, active: true },
];

describe("cupo del fiado", () => {
  const terms = { enabled: true, limit: $(100_000), balance: $(60_000) };

  it("deja fiar mientras saldo + lo nuevo no pase del cupo", () => {
    expect(availableCredit(terms)).toBe($(40_000));
    expect(checkCredit(terms, $(40_000))).toEqual({ ok: true });
  });
  it("rechaza lo que pasa del cupo y dice cuánto queda disponible", () => {
    const r = checkCredit(terms, $(40_001));
    expect(r).toEqual({ ok: false, error: { code: "credit_limit", available: $(40_000), balance: $(60_000), limit: $(100_000) } });
    if (!r.ok) expect(creditErrorMessage(r.error, "Doña Rosa")).toMatch(/Supera el cupo a Doña Rosa.*solo puede fiar \$\s?40\.000/);
  });
  it("sin cliente o sin fiado activo no se fía", () => {
    expect(checkCredit(null, $(1_000))).toMatchObject({ ok: false, error: { code: "credit_no_customer" } });
    expect(checkCredit({ ...terms, enabled: false }, $(1_000))).toMatchObject({ ok: false, error: { code: "credit_disabled" } });
    expect(availableCredit({ ...terms, enabled: false })).toBe(0);
  });
  it("con el cupo copado (o bajado por debajo del saldo) no hay disponible", () => {
    expect(availableCredit({ enabled: true, limit: $(50_000), balance: $(60_000) })).toBe(0);
    expect(checkCredit({ enabled: true, limit: $(50_000), balance: $(60_000) }, $(1))).toMatchObject({ ok: false, error: { code: "credit_limit", available: 0 } });
  });
  it("valida el cupo que pone el admin", () => {
    expect(validateCreditLimit(true, $(200_000))).toBeNull();
    expect(validateCreditLimit(true, 0)).toMatch(/mayor que cero/);
    expect(validateCreditLimit(false, 0)).toBeNull();
    expect(validateCreditLimit(true, -1)).toMatch(/no es válido/);
    expect(validateCreditLimit(true, 1.5)).toMatch(/no es válido/);
  });
});

describe("saldo (libro de movimientos)", () => {
  it("la venta fiada suma; abono, anulación y devolución restan", () => {
    const moves = [
      { type: "sale" as const, amount: $(30_000) },
      { type: "sale" as const, amount: $(20_000) },
      { type: "payment" as const, amount: $(10_000) },
      { type: "return" as const, amount: $(5_000) },
      { type: "void" as const, amount: $(20_000) },
    ];
    expect(ledgerBalance(moves)).toBe($(15_000));
    let b = 0;
    for (const m of moves) b = applyMove(b, m.type, m.amount)!;
    expect(b).toBe($(15_000));
  });
  it("nunca queda negativo", () => {
    expect(applyMove($(5_000), "payment", $(5_001))).toBeNull();
    expect(applyMove($(5_000), "payment", 0)).toBeNull();
    expect(applyMove($(5_000), "payment", $(5_000))).toBe(0);
  });
});

describe("abonos", () => {
  it("no puede pasar del saldo", () => {
    expect(checkPayment($(12_000), $(12_001))).toMatchObject({ ok: false, code: "exceeds_balance" });
    expect(checkPayment($(12_000), $(12_000))).toEqual({ ok: true });
  });
  it("debe ser positivo y solo si hay deuda", () => {
    expect(checkPayment($(12_000), 0)).toMatchObject({ ok: false, code: "invalid" });
    expect(checkPayment(0, $(1_000))).toMatchObject({ ok: false, code: "no_debt" });
  });
  it("el abono en efectivo entra al cajón como «Abonos de fiado»", () => {
    const moves = [
      { type: "opening" as const, amount: $(50_000) },
      { type: "sale" as const, amount: $(10_000) },
      { type: "credit_payment" as const, amount: $(8_000) },
    ];
    expect(expectedCash(moves)).toBe($(68_000));
    expect(sessionBreakdown(moves).drawer.creditPayments).toBe($(8_000));
  });
});

describe("venta mixta con fiado", () => {
  it("paga $10.000 en efectivo y el resto queda fiado: a la caja solo entra el efectivo", () => {
    const r = settleSale($(25_000), $(15_000), [{ methodId: CASH, amount: $(10_000) }], methods);
    expect(r).toMatchObject({ ok: true, credit: $(15_000), cashApplied: $(10_000), change: 0 });
  });
  it("con efectivo de más da vuelto sobre lo que no es fiado", () => {
    const r = settleSale($(25_000), $(15_000), [{ methodId: CASH, amount: $(20_000) }], methods);
    expect(r).toMatchObject({ ok: true, change: $(10_000), cashApplied: $(10_000), credit: $(15_000) });
  });
  it("todo fiado no lleva pagos ni toca la caja", () => {
    expect(settleSale($(25_000), $(25_000), [], methods)).toEqual({ ok: true, payments: [], change: 0, cashApplied: 0, credit: $(25_000) });
    expect(settleSale($(25_000), $(25_000), [{ methodId: CASH, amount: $(1_000) }], methods)).toMatchObject({ ok: false, error: { code: "credit_sin_pagos" } });
  });
  it("lo fiado no puede pasar del total y lo pagado debe cubrir el resto", () => {
    expect(settleSale($(25_000), $(25_001), [], methods)).toMatchObject({ ok: false, error: { code: "credit_excede" } });
    expect(settleSale($(25_000), $(15_000), [{ methodId: CARD, amount: $(5_000) }], methods)).toMatchObject({ ok: false, error: { code: "faltante", missing: $(5_000) } });
    expect(settleSale($(25_000), $(15_000), [{ methodId: CARD, amount: $(12_000) }], methods)).toMatchObject({ ok: false, error: { code: "exceso_sin_efectivo" } });
    expect(splitCredit($(25_000), $(15_000))).toEqual({ ok: true, due: $(10_000) });
  });
  it("sin fiado se comporta como antes", () => {
    expect(settleSale($(8_000), 0, [{ methodId: CASH, amount: $(10_000) }], methods)).toMatchObject({ ok: true, change: $(2_000), credit: 0 });
  });
});

describe("anulación y devolución de una venta fiada", () => {
  it("rebaja la deuda primero y reembolsa el resto", () => {
    expect(creditRelief($(10_000), $(15_000), $(40_000))).toEqual({ toCredit: $(10_000), toRefund: 0 });
    // venta de 25.000 (10.000 efectivo + 15.000 fiado) devuelta toda: 15.000 al fiado, 10.000 se reembolsan
    expect(creditRelief($(25_000), $(15_000), $(40_000))).toEqual({ toCredit: $(15_000), toRefund: $(10_000) });
  });
  it("si el cliente ya abonó, no rebaja más de lo que debe: lo abonado se le devuelve", () => {
    expect(creditRelief($(15_000), $(15_000), $(5_000))).toEqual({ toCredit: $(5_000), toRefund: $(10_000) });
    expect(creditRelief($(15_000), $(15_000), 0)).toEqual({ toCredit: 0, toRefund: $(15_000) });
  });
});

describe("antigüedad de la deuda", () => {
  const d = (s: string) => new Date(`${s}T12:00:00Z`);
  it("los abonos pagan primero lo más viejo", () => {
    const moves = [
      { type: "sale" as const, amount: $(10_000), saleId: 1, createdAt: d("2026-11-01") },
      { type: "sale" as const, amount: $(20_000), saleId: 2, createdAt: d("2026-11-20") },
      { type: "payment" as const, amount: $(10_000), saleId: null, createdAt: d("2026-11-25") },
    ];
    expect(oldestOpenCharge(moves)).toEqual(d("2026-11-20"));
  });
  it("la anulación rebaja su propia venta, no la más vieja", () => {
    const moves = [
      { type: "sale" as const, amount: $(10_000), saleId: 1, createdAt: d("2026-11-01") },
      { type: "sale" as const, amount: $(20_000), saleId: 2, createdAt: d("2026-11-20") },
      { type: "void" as const, amount: $(20_000), saleId: 2, createdAt: d("2026-11-21") },
    ];
    expect(oldestOpenCharge(moves)).toEqual(d("2026-11-01"));
  });
  it("a paz y salvo no hay deuda vieja", () => {
    expect(oldestOpenCharge([
      { type: "sale", amount: $(10_000), saleId: 1, createdAt: d("2026-11-01") },
      { type: "payment", amount: $(10_000), saleId: null, createdAt: d("2026-11-02") },
    ])).toBeNull();
  });
  it("se dice en días o meses", () => {
    expect(debtAge(d("2026-12-15"), d("2026-12-15")).label).toBe("hoy");
    expect(debtAge(d("2026-12-14"), d("2026-12-15")).label).toBe("hace 1 día");
    expect(debtAge(d("2026-11-15"), d("2026-12-15"))).toEqual({ days: 30, label: "hace 30 días" });
    expect(debtAge(d("2026-09-01"), d("2026-12-15")).label).toBe("hace 3 meses");
  });
});

describe("cobro por WhatsApp", () => {
  it("mensaje amable con la tienda y el saldo", () => {
    const m = collectMessage("Rosa Elena Pérez", "MiTiendita", $(45_500));
    expect(m).toMatch(/^Hola Rosa, te saludamos de MiTiendita/);
    expect(m).toMatch(/saldo pendiente de \$\s?45\.500/);
  });
  it("enlace wa.me con el texto codificado", () => {
    expect(waLink("573001234567", "Hola Rosa & cía")).toBe("https://wa.me/573001234567?text=Hola%20Rosa%20%26%20c%C3%ADa");
  });
});

describe("permisos del fiado", async () => {
  const { can } = await import("./permissions");
  it("el cajero vende a fiado y registra abonos, pero no cambia cupos", () => {
    expect(can("cajero", "credit.sell")).toBe(true);
    expect(can("cajero", "credit.collect")).toBe(true);
    expect(can("cajero", "credit.manage")).toBe(false);
  });
  it("solo el admin cambia cupos; el comprador no toca el fiado", () => {
    expect(can("admin", "credit.manage")).toBe(true);
    expect(["credit.sell", "credit.collect", "credit.manage"].some((p) => can("comprador", p as never))).toBe(false);
  });
});
