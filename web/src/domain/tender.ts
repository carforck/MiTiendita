import type { Cents } from "./money";

/** Billetes colombianos en circulación (en centavos), para los botones del cobro. */
export const COP_BILLS: Cents[] = [2_000_00, 5_000_00, 10_000_00, 20_000_00, 50_000_00, 100_000_00];

/**
 * Lo que entrega el cliente por cada método (centavos). Los billetes SUMAN al método elegido:
 * tocar 20.000 y luego 5.000 deja 25.000, sin borrar lo que ya se puso en otros métodos (pago mixto).
 */
export type Tender = Record<number, Cents>;

const others = (t: Tender, methodId: number) => Object.entries(t).reduce((s, [id, v]) => (Number(id) === methodId ? s : s + v), 0);

/** Falta por cubrir con `methodId` (lo debido menos lo que ya traen los demás métodos). */
export function roomFor(t: Tender, methodId: number, due: Cents): Cents {
  return Math.max(due - others(t, methodId), 0);
}

/**
 * Suma un billete al método. Solo el efectivo puede pasarse del total (da vuelto);
 * en datáfono o transferencia el monto se detiene en lo que falta.
 */
export function addBill(t: Tender, methodId: number, bill: Cents, opts: { cash: boolean; due: Cents }): Tender {
  if (!Number.isSafeInteger(bill) || bill <= 0) return t;
  const cur = t[methodId] ?? 0;
  let next = cur + bill;
  if (!opts.cash) next = Math.max(cur, Math.min(next, roomFor(t, methodId, opts.due)));
  return { ...t, [methodId]: next };
}

/** "Exacto": completa con este método lo que falta. Nunca baja lo ya digitado ni toca los otros métodos. */
export function fillExact(t: Tender, methodId: number, due: Cents): Tender {
  const cur = t[methodId] ?? 0;
  const room = roomFor(t, methodId, due);
  return room > cur ? { ...t, [methodId]: room } : t;
}

/** Totales del cobro: recibido, falta, vuelto y si los métodos sin vuelto se pasaron del total. */
export function tenderSummary(t: Tender, due: Cents, isCash: (methodId: number) => boolean) {
  const paid = Object.values(t).reduce((s, v) => s + v, 0);
  const nonCash = Object.entries(t).reduce((s, [id, v]) => (isCash(Number(id)) ? s : s + v), 0);
  const missing = Math.max(due - paid, 0);
  const overNonCash = nonCash > due;
  return { paid, missing, change: Math.max(paid - due, 0), overNonCash, ready: missing === 0 && !overNonCash };
}
