import type { Cents } from "./money";

/** Movimientos de caja del turno. Los montos son positivos; el tipo define el signo. */
export type CashMoveType = "opening" | "sale" | "refund" | "void" | "cash_in" | "cash_out" | "expense" | "credit_payment";
export const CASH_SIGN: Record<CashMoveType, 1 | -1> = {
  opening: 1,
  sale: 1,
  cash_in: 1,
  refund: -1,
  void: -1,
  cash_out: -1,
  expense: -1,
  credit_payment: 1, // abono de fiado en efectivo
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
      creditPayments: sum((m) => inDrawer(m) && m.type === "credit_payment"),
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

/* ───────────── Cierre ciego: conteo por denominación y diferencia ───────────── */

/** Denominaciones colombianas vigentes, en centavos (de mayor a menor). */
export const DENOMINATIONS: readonly { value: Cents; kind: "billete" | "moneda" }[] = [
  { value: 100_000_00, kind: "billete" },
  { value: 50_000_00, kind: "billete" },
  { value: 20_000_00, kind: "billete" },
  { value: 10_000_00, kind: "billete" },
  { value: 5_000_00, kind: "billete" },
  { value: 2_000_00, kind: "billete" },
  { value: 1_000_00, kind: "moneda" },
  { value: 500_00, kind: "moneda" },
  { value: 200_00, kind: "moneda" },
  { value: 100_00, kind: "moneda" },
  { value: 50_00, kind: "moneda" },
];
const DENOM_VALUES = new Set(DENOMINATIONS.map((d) => d.value));
/** Tope de piezas por denominación (evita desbordes y errores de dedo absurdos). */
export const MAX_PIECES = 100_000;

/** Conteo del cajero: cantidad de piezas por denominación (clave = valor en centavos). */
export type DenominationCount = Record<string, number>;

/** Total contado (centavos) a partir de las piezas de cada denominación. */
export function sumDenominations(count: DenominationCount): Cents {
  return Object.entries(count).reduce((s, [k, n]) => s + Number(k) * n, 0);
}

/**
 * Valida y normaliza un conteo que llega del cliente: solo denominaciones conocidas,
 * cantidades enteras 0..MAX_PIECES; se descartan las que van en cero. null si algo no cuadra.
 */
export function parseDenominations(raw: unknown): DenominationCount | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: DenominationCount = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const value = Number(k);
    if (!DENOM_VALUES.has(value)) return null;
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > MAX_PIECES) return null;
    if (v > 0) out[String(value)] = v;
  }
  return out;
}

/** Diferencia de más de esto (en valor absoluto) exige justificación al cerrar. */
export const JUSTIFY_THRESHOLD: Cents = 2_000_00;
export const JUSTIFICATION_MIN = 10;

export function needsJustification(difference: Cents, threshold: Cents = JUSTIFY_THRESHOLD): boolean {
  return Math.abs(difference) > threshold;
}

/** "Sobrante +$ 2.000", "Faltante −$ 500", "Cuadra exacto". */
export function differenceLabel(difference: Cents, fmt: (c: Cents) => string): string {
  if (difference === 0) return "Cuadra exacto";
  return difference > 0 ? `Sobrante +${fmt(difference)}` : `Faltante −${fmt(-difference)}`;
}
