import type { Cents } from "./money";

export type MethodKind = "cash" | "other";
export interface PaymentMethodInfo {
  id: number;
  kind: MethodKind;
  active: boolean;
}
export interface PaymentInput {
  methodId: number;
  amount: Cents; // lo que entrega el cliente por ese método
}
export interface SettledPayment {
  methodId: number;
  kind: MethodKind;
  tendered: Cents; // entregado
  applied: Cents; // lo que queda para la venta (tendered − vuelto en efectivo)
}
export type PaymentError =
  | { code: "sin_metodos" }
  | { code: "invalid_payment" }
  | { code: "faltante"; missing: Cents }
  | { code: "exceso_sin_efectivo" }
  | { code: "vuelto_excede_efectivo" };

/**
 * Valida y liquida el cobro (R04–R08). A diferencia del sistema legado, se guarda por separado
 * lo entregado y lo aplicado: el vuelto sale del efectivo, así la caja cuadra con `applied`.
 */
export function settlePayments(
  total: Cents,
  payments: PaymentInput[],
  methods: PaymentMethodInfo[],
): { ok: true; payments: SettledPayment[]; change: Cents; cashApplied: Cents } | { ok: false; error: PaymentError } {
  const map = new Map(methods.map((m) => [m.id, m]));
  if (!methods.some((m) => m.active)) return { ok: false, error: { code: "sin_metodos" } };

  const merged = new Map<number, number>(); // R05
  for (const p of payments) {
    const m = map.get(p.methodId);
    if (!m || !m.active || !Number.isInteger(p.amount) || p.amount <= 0) return { ok: false, error: { code: "invalid_payment" } };
    merged.set(p.methodId, (merged.get(p.methodId) ?? 0) + p.amount);
  }
  if (merged.size === 0) return { ok: false, error: { code: "invalid_payment" } };

  const sum = [...merged.values()].reduce((a, b) => a + b, 0);
  if (sum < total) return { ok: false, error: { code: "faltante", missing: total - sum } };

  const change = sum - total;
  const cash = [...merged].filter(([id]) => map.get(id)!.kind === "cash").reduce((s, [, v]) => s + v, 0);
  if (change > 0 && cash === 0) return { ok: false, error: { code: "exceso_sin_efectivo" } };
  if (change > cash) return { ok: false, error: { code: "vuelto_excede_efectivo" } };

  // El vuelto se descuenta de las líneas en efectivo (en orden)
  let pendingChange = change;
  const settled: SettledPayment[] = [...merged].map(([methodId, tendered]) => {
    const kind = map.get(methodId)!.kind;
    let applied = tendered;
    if (kind === "cash" && pendingChange > 0) {
      const take = Math.min(pendingChange, tendered);
      applied -= take;
      pendingChange -= take;
    }
    return { methodId, kind, tendered, applied };
  });
  const cashApplied = settled.filter((p) => p.kind === "cash").reduce((s, p) => s + p.applied, 0);
  return { ok: true, payments: settled.filter((p) => p.applied > 0 || p.kind !== "cash"), change, cashApplied };
}
