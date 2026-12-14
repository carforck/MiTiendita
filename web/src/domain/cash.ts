import type { Cents } from "./money";

/** Movimientos de caja del turno. Los montos son positivos; el tipo define el signo. */
export type CashMoveType = "opening" | "sale" | "refund" | "void" | "cash_in" | "cash_out" | "expense";
export const CASH_SIGN: Record<CashMoveType, 1 | -1> = {
  opening: 1,
  sale: 1,
  cash_in: 1,
  refund: -1,
  void: -1,
  cash_out: -1,
  expense: -1,
};

/**
 * Bolsillos de efectivo de un turno: el cajón (ventas, cambio) y el "fondo aparte" que le dejan al cajero
 * para pagar proveedores. Se cuentan por separado al cerrar. Un movimiento sin bolsillo es del cajón.
 */
export type Pocket = "drawer" | "fund";
export const POCKET_LABEL: Record<Pocket, string> = { drawer: "Cajón", fund: "Fondo aparte" };

type Move = { type: CashMoveType; amount: Cents; pocket?: Pocket | null };

/** Efectivo esperado en un bolsillo (por defecto el cajón, compatible con los movimientos de antes). */
export function expectedCash(moves: Move[], pocket: Pocket = "drawer"): Cents {
  return moves.reduce((s, m) => ((m.pocket ?? "drawer") === pocket ? s + CASH_SIGN[m.type] * m.amount : s), 0);
}

export function expectedByPocket(moves: Move[]): Record<Pocket, Cents> {
  return { drawer: expectedCash(moves, "drawer"), fund: expectedCash(moves, "fund") };
}

export type CloseStatus = "cuadra" | "sobrante" | "faltante";
export function closeResult(expected: Cents, counted: Cents): { difference: Cents; status: CloseStatus } {
  const difference = counted - expected;
  return { difference, status: difference === 0 ? "cuadra" : difference > 0 ? "sobrante" : "faltante" };
}

/** Arqueo doble: cajón siempre; fondo aparte solo si el turno tuvo fondo. */
export function closeDouble(
  expected: Record<Pocket, Cents>,
  counted: { drawer: Cents; fund?: Cents | null },
  hasFund: boolean,
): { drawer: ReturnType<typeof closeResult> & { expected: Cents; counted: Cents }; fund: (ReturnType<typeof closeResult> & { expected: Cents; counted: Cents }) | null } {
  const drawer = { expected: expected.drawer, counted: counted.drawer, ...closeResult(expected.drawer, counted.drawer) };
  if (!hasFund) return { drawer, fund: null };
  const fc = counted.fund ?? 0;
  return { drawer, fund: { expected: expected.fund, counted: fc, ...closeResult(expected.fund, fc) } };
}

/** Texto corto del resultado de un arqueo: "cuadra", "sobrante de $ 2.000", "faltante de $ 500". */
export function closeText(r: { status: CloseStatus; difference: Cents }, fmt: (c: Cents) => string): string {
  return r.status === "cuadra" ? "cuadra" : `${r.status} de ${fmt(Math.abs(r.difference))}`;
}

/** Desglose del turno para el arqueo: de dónde entró y salió cada peso, por bolsillo. */
export type BreakdownMove = Move & { expenseKind?: "expense" | "supplier_payment" | null };
export function sessionBreakdown(moves: BreakdownMove[]) {
  const sum = (f: (m: BreakdownMove) => boolean) => moves.filter(f).reduce((s, m) => s + m.amount, 0);
  const inDrawer = (m: BreakdownMove) => (m.pocket ?? "drawer") === "drawer";
  const inFund = (m: BreakdownMove) => m.pocket === "fund";
  return {
    drawer: {
      opening: sum((m) => inDrawer(m) && m.type === "opening"),
      sales: sum((m) => inDrawer(m) && m.type === "sale"),
      refunds: sum((m) => inDrawer(m) && (m.type === "refund" || m.type === "void")),
      cashIn: sum((m) => inDrawer(m) && m.type === "cash_in"),
      cashOut: sum((m) => inDrawer(m) && m.type === "cash_out"),
      expenses: sum((m) => inDrawer(m) && m.type === "expense" && m.expenseKind !== "supplier_payment"),
      supplierPayments: sum((m) => inDrawer(m) && m.type === "expense" && m.expenseKind === "supplier_payment"),
      expected: expectedCash(moves, "drawer"),
    },
    fund: {
      opening: sum((m) => inFund(m) && m.type === "opening"),
      paid: sum((m) => inFund(m) && CASH_SIGN[m.type] < 0),
      expected: expectedCash(moves, "fund"),
    },
  };
}
