import { describe, expect, it } from "vitest";
import {
  DENOMINATIONS, JUSTIFY_THRESHOLD, closeResult, differenceLabel, needsJustification, parseDenominations, sumDenominations,
} from "./cash";
import { validatePin } from "./pin";

const fmt = (c: number) => `$${c / 100}`;

describe("conteo por denominación", () => {
  it("tiene los billetes y monedas colombianos de mayor a menor", () => {
    expect(DENOMINATIONS.map((d) => d.value / 100)).toEqual([100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]);
    expect(DENOMINATIONS.filter((d) => d.kind === "moneda").map((d) => d.value / 100)).toEqual([1000, 500, 200, 100, 50]);
  });
  it("suma piezas × valor en centavos", () => {
    expect(sumDenominations({})).toBe(0);
    // 2×100.000 + 1×50.000 + 3×2.000 + 7×50 = 256.350
    expect(sumDenominations({ "10000000": 2, "5000000": 1, "200000": 3, "5000": 7 })).toBe(256_350_00);
    // solo monedas: 4×1.000 + 3×500 + 2×200 + 1×100 = 6.000
    expect(sumDenominations({ "100000": 4, "50000": 3, "20000": 2, "10000": 1 })).toBe(6_000_00);
  });
  it("acepta solo denominaciones conocidas y cantidades enteras no negativas", () => {
    expect(parseDenominations({ "10000000": 1, "5000": 0 })).toEqual({ "10000000": 1 });
    expect(parseDenominations({ "300000": 1 })).toBeNull(); // no existe el billete de 3.000
    expect(parseDenominations({ "5000": -1 })).toBeNull();
    expect(parseDenominations({ "5000": 1.5 })).toBeNull();
    expect(parseDenominations({ "5000": "3" })).toBeNull();
    expect(parseDenominations([1, 2])).toBeNull();
    expect(parseDenominations(null)).toBeNull();
    expect(parseDenominations({})).toEqual({});
  });
});

describe("diferencia del cierre ciego", () => {
  it("marca sobrante o faltante con su signo", () => {
    expect(closeResult(100_000_00, 100_000_00)).toEqual({ difference: 0, status: "cuadra" });
    expect(closeResult(100_000_00, 103_000_00)).toEqual({ difference: 3_000_00, status: "sobrante" });
    expect(closeResult(100_000_00, 99_500_00)).toEqual({ difference: -500_00, status: "faltante" });
    expect(differenceLabel(0, fmt)).toBe("Cuadra exacto");
    expect(differenceLabel(3_000_00, fmt)).toBe("Sobrante +$3000");
    expect(differenceLabel(-500_00, fmt)).toBe("Faltante −$500");
  });
  it("pide justificación solo si la diferencia pasa del umbral ($2.000)", () => {
    expect(JUSTIFY_THRESHOLD).toBe(2_000_00);
    expect(needsJustification(0)).toBe(false);
    expect(needsJustification(2_000_00)).toBe(false);
    expect(needsJustification(-2_000_00)).toBe(false);
    expect(needsJustification(2_050_00)).toBe(true);
    expect(needsJustification(-2_050_00)).toBe(true);
    expect(needsJustification(600_00, 500_00)).toBe(true);
  });
  it("cuadra el conteo por billetes contra lo esperado", () => {
    const counted = sumDenominations({ "5000000": 2, "1000000": 1, "100000": 2 });
    expect(counted).toBe(112_000_00);
    expect(closeResult(110_000_00, counted)).toEqual({ difference: 2_000_00, status: "sobrante" });
  });
});

describe("PIN de desbloqueo", () => {
  it("acepta 4 a 6 dígitos", () => {
    expect(validatePin("2580")).toEqual({ ok: true, value: "2580" });
    expect(validatePin("719384")).toEqual({ ok: true, value: "719384" });
  });
  it.each(["123", "1234567", "12a4", "", "0000", "1234", "6543"])("rechaza %s", (p) => {
    expect(validatePin(p).ok).toBe(false);
  });
});
