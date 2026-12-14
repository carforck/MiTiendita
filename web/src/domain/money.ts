/**
 * Dinero en céntimos enteros (R01). Nunca se compara ni suma con floats.
 * Formato de entrada aceptado (es-CO): "12500", "12.500", "12.500,50", "12500.5", "12,5".
 */
export type Cents = number;

export const MAX_SALE_CENTS = 99_999_999_99; // R03

/** Convierte texto/número a céntimos. Devuelve null si es inválido o negativo. */
export function toCents(input: string | number | null | undefined): Cents | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    return Math.round(input * 100);
  }
  let s = input.trim().replace(/\s|\$/g, "");
  if (s === "" || s.startsWith("-")) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // El separador que aparece último es el decimal; el otro es de miles.
    const dec = lastComma > lastDot ? "," : ".";
    const thou = dec === "," ? "." : ",";
    s = s.split(thou).join("").replace(dec, ".");
  } else if (lastComma >= 0 || lastDot >= 0) {
    const sep = lastComma >= 0 ? "," : ".";
    const parts = s.split(sep);
    // "12.500" / "1.000.000" → miles; "12,5" / "12.50" → decimal (corrige el hallazgo "1,000" → 1,00)
    const isThousands =
      !/^0/.test(parts[0]) && parts[0].length <= 3 && parts.slice(1).every((g) => g.length === 3) && (parts.length > 2 || parts[1].length === 3);
    s = isThousands ? parts.join("") : parts.join(".");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const [int, frac = ""] = s.split(".");
  const frac3 = (frac + "000").slice(0, 3);
  let cents = Number(int) * 100 + Number(frac3.slice(0, 2));
  if (Number(frac3[2]) >= 5) cents += 1; // mitad hacia arriba
  return Number.isSafeInteger(cents) ? cents : null;
}

export function fromCents(c: Cents): number {
  return c / 100;
}

const fmt = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 0 });
/** Pesos colombianos sin centavos (se redondea al peso solo para mostrar). */
export function formatMoney(c: Cents): string {
  return fmt.format(Math.round(c / 100));
}

/** Redondeo bancario no: mitad hacia arriba, sobre enteros. */
export function mulDivRound(a: number, b: number, d: number): number {
  return Math.round((a * b) / d);
}

/**
 * Formatea mientras se digita (es-CO): pone los puntos de miles solos y deja la coma para decimales.
 * "12500" → "12.500"; "1234567,5" → "1.234.567,5"; "0012" → "12". Lo que devuelve, `toCents` lo lee igual.
 */
export function formatTyping(raw: string, decimals = 2): string {
  const s = raw.replace(/[^\d,]/g, "");
  const i = s.indexOf(",");
  let int = (i === -1 ? s : s.slice(0, i)).replace(/^0+(?=\d)/, "").slice(0, 13);
  const dec = i === -1 || decimals === 0 ? null : s.slice(i + 1).replace(/,/g, "").slice(0, decimals);
  if (int === "" && dec !== null) int = "0";
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec === null ? grouped : `${grouped},${dec}`;
}
