import type { Cents } from "./money";

/** Movimientos de caja del turno. Los montos son positivos; el tipo define el signo. */
export type CashMoveType = "opening" | "sale" | "refund" | "void" | "cash_in" | "cash_out";
export const CASH_SIGN: Record<CashMoveType, 1 | -1> = {
  opening: 1,
  sale: 1,
  cash_in: 1,
  refund: -1,
  void: -1,
  cash_out: -1,
};

export function expectedCash(moves: { type: CashMoveType; amount: Cents }[]): Cents {
  return moves.reduce((s, m) => s + CASH_SIGN[m.type] * m.amount, 0);
}

export function closeResult(expected: Cents, counted: Cents): { difference: Cents; status: "cuadra" | "sobrante" | "faltante" } {
  const difference = counted - expected;
  return { difference, status: difference === 0 ? "cuadra" : difference > 0 ? "sobrante" : "faltante" };
}
