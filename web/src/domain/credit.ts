/**
 * Fiado (venta a crédito a clientes de confianza): reglas puras, sin BD.
 *
 * - El saldo del cliente sale de un libro de movimientos: la venta fiada suma; el abono, la anulación
 *   y la devolución restan. Nunca queda negativo (no hay "saldo a favor").
 * - El cupo es el máximo que el cliente puede deber: saldo + lo nuevo ≤ cupo.
 * - El fiado no es dinero recibido: no entra a la caja ni a "cobrado por método", pero sí es venta.
 */
import { formatMoney, MAX_SALE_CENTS, type Cents } from "./money";

export type CreditMoveType = "sale" | "payment" | "void" | "return";
export const CREDIT_SIGN: Record<CreditMoveType, 1 | -1> = { sale: 1, payment: -1, void: -1, return: -1 };
export const CREDIT_MOVE_LABEL: Record<CreditMoveType, string> = {
  sale: "Venta fiada",
  payment: "Abono",
  void: "Venta anulada",
  return: "Devolución",
};

export interface CreditTerms {
  enabled: boolean;
  limit: Cents;
  balance: Cents;
}

/** Lo que aún puede fiar el cliente (0 si no tiene fiado o ya copó el cupo). */
export function availableCredit(t: CreditTerms): Cents {
  return t.enabled ? Math.max(t.limit - t.balance, 0) : 0;
}

export type CreditCheckError =
  | { code: "credit_no_customer" }
  | { code: "credit_disabled" }
  | { code: "credit_invalid" }
  | { code: "credit_limit"; available: Cents; balance: Cents; limit: Cents };

/** ¿Se puede fiar `amount` a este cliente? `null` = consumidor final (sin cliente elegido). */
export function checkCredit(t: CreditTerms | null, amount: Cents): { ok: true } | { ok: false; error: CreditCheckError } {
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, error: { code: "credit_invalid" } };
  if (!t) return { ok: false, error: { code: "credit_no_customer" } };
  if (!t.enabled) return { ok: false, error: { code: "credit_disabled" } };
  if (t.balance + amount > t.limit) return { ok: false, error: { code: "credit_limit", available: availableCredit(t), balance: t.balance, limit: t.limit } };
  return { ok: true };
}

export function creditErrorMessage(e: CreditCheckError, customerName?: string): string {
  const who = customerName ? ` a ${customerName}` : "";
  switch (e.code) {
    case "credit_no_customer": return "Para fiar, elige primero el cliente.";
    case "credit_disabled": return `No se le puede fiar${who}: no tiene fiado activo. El administrador lo activa en la ficha del cliente.`;
    case "credit_invalid": return "El monto a fiar no es válido.";
    case "credit_limit":
      return e.available > 0
        ? `Supera el cupo${who}: debe ${formatMoney(e.balance)} de un cupo de ${formatMoney(e.limit)}; solo puede fiar ${formatMoney(e.available)} más.`
        : `Supera el cupo${who}: ya debe ${formatMoney(e.balance)} y su cupo es ${formatMoney(e.limit)}. Que abone antes de fiarle más.`;
  }
}

/** Validación del cupo que pone el admin. */
export function validateCreditLimit(enabled: boolean, limit: Cents): string | null {
  if (!Number.isSafeInteger(limit) || limit < 0) return "El cupo no es válido.";
  if (limit > MAX_SALE_CENTS) return "El cupo es demasiado alto.";
  if (enabled && limit <= 0) return "Pon un cupo mayor que cero para poder fiar.";
  return null;
}

/** Abono: positivo, entero y nunca mayor que lo que debe. */
export function checkPayment(balance: Cents, amount: Cents): { ok: true } | { ok: false; code: "invalid" | "no_debt" | "exceeds_balance"; message: string } {
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, code: "invalid", message: "Escribe cuánto abona." };
  if (balance <= 0) return { ok: false, code: "no_debt", message: "El cliente no debe nada." };
  if (amount > balance) return { ok: false, code: "exceeds_balance", message: `El abono no puede pasar del saldo: debe ${formatMoney(balance)}.` };
  return { ok: true };
}

/** Saldo después de un movimiento. null si quedaría negativo (no se permite). */
export function applyMove(balance: Cents, type: CreditMoveType, amount: Cents): Cents | null {
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  const next = balance + CREDIT_SIGN[type] * amount;
  return next < 0 ? null : next;
}

/** Recalcula el saldo desde el libro (para conciliar el valor cacheado en customers.credit_balance). */
export function ledgerBalance(moves: { type: CreditMoveType; amount: Cents }[]): Cents {
  return moves.reduce((s, m) => s + CREDIT_SIGN[m.type] * m.amount, 0);
}

/**
 * Al anular o devolver una venta fiada, cuánto se rebaja del saldo y cuánto se le devuelve al cliente.
 * - `amount`: lo que se anula o devuelve.
 * - `outstanding`: lo fiado de esa venta que aún no se ha rebajado por devoluciones anteriores.
 * - `balance`: lo que debe hoy el cliente (si ya abonó, no se puede rebajar más de lo que debe).
 * Primero se rebaja la deuda; lo demás (pagado en caja o ya abonado) se reembolsa.
 */
export function creditRelief(amount: Cents, outstanding: Cents, balance: Cents): { toCredit: Cents; toRefund: Cents } {
  const toCredit = Math.max(0, Math.min(amount, outstanding, balance));
  return { toCredit, toRefund: amount - toCredit };
}

/**
 * Cobro mixto con fiado: `credit` queda debiendo y el resto (`due`) se paga con los métodos.
 * Devuelve lo que falta por pagar con dinero, o el error.
 */
export function splitCredit(total: Cents, credit: Cents): { ok: true; due: Cents } | { ok: false; message: string } {
  if (!Number.isSafeInteger(credit) || credit < 0) return { ok: false, message: "El monto a fiar no es válido." };
  if (credit > total) return { ok: false, message: "Lo fiado no puede pasar del total de la venta." };
  return { ok: true, due: total - credit };
}

/**
 * Fecha de la deuda más vieja sin pagar. Las anulaciones y devoluciones rebajan su propia venta;
 * los abonos pagan primero lo más viejo (FIFO). null si no debe nada.
 */
export function oldestOpenCharge(moves: { type: CreditMoveType; amount: Cents; saleId: number | null; createdAt: Date }[]): Date | null {
  const charges: { saleId: number | null; at: Date; left: Cents }[] = [];
  let unapplied = 0; // rebajas que no encontraron su venta (o pagos de más): se aplican FIFO
  const sorted = [...moves].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const m of sorted) {
    if (m.type === "sale") { charges.push({ saleId: m.saleId, at: m.createdAt, left: m.amount }); continue; }
    let rest = m.amount;
    if (m.type !== "payment" && m.saleId !== null) {
      const c = charges.find((x) => x.saleId === m.saleId && x.left > 0);
      if (c) { const take = Math.min(c.left, rest); c.left -= take; rest -= take; }
    }
    unapplied += rest;
    for (const c of charges) {
      if (unapplied <= 0) break;
      const take = Math.min(c.left, unapplied);
      c.left -= take;
      unapplied -= take;
    }
  }
  return charges.find((c) => c.left > 0)?.at ?? null;
}

/** "hoy", "hace 1 día", "hace 12 días", "hace 2 meses". */
export function debtAge(since: Date, now: Date = new Date()): { days: number; label: string } {
  const days = Math.max(0, Math.floor((now.getTime() - since.getTime()) / 86_400_000));
  if (days === 0) return { days, label: "hoy" };
  if (days < 60) return { days, label: `hace ${days} ${days === 1 ? "día" : "días"}` };
  const months = Math.floor(days / 30);
  return { days, label: `hace ${months} meses` };
}

/** Mensaje amable para cobrar por WhatsApp. */
export function collectMessage(customerName: string, store: string, balance: Cents): string {
  const first = customerName.trim().split(/\s+/)[0] || customerName;
  return (
    `Hola ${first}, te saludamos de ${store}. 😊\n` +
    `Te recordamos que tienes un saldo pendiente de ${formatMoney(balance)} por compras fiadas.\n` +
    `Puedes abonar cuando pases por la tienda o por transferencia. ¡Gracias por tu confianza!`
  );
}

/** Enlace wa.me con el mensaje (número ya con indicativo, solo dígitos). */
export function waLink(number: string, text: string): string {
  return `https://wa.me/${number.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
