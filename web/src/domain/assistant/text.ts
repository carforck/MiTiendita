/**
 * Utilidades de texto del Ayudante (puras, sin E/S): normalizar, partir en palabras,
 * comparar con errores de tipeo y leer números y montos dichos "a la colombiana".
 */
import type { Cents } from "../money";

/** Minúsculas, sin tildes ni signos (deja dígitos, comas y puntos de los números). */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿?¡!"“”«»()]/g, " ")
    .replace(/(\d)\s*[.,]\s*(?=\d{3}\b)/g, "$1") // 20.000 / 20,000 → 20000
    .replace(/[^a-z0-9ñ,.\s$-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Palabras de un texto ya normalizado. Separa "500g" → "500 g" y "3x" → "3 x". */
export function words(s: string): string[] {
  return normalize(s)
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .split(/[\s,;.\-/]+/)
    .filter(Boolean);
}

/** Formas de una palabra para comparar singular y plural: "panes" → panes, pane, pan. */
export function variants(w: string): string[] {
  const out = [w];
  if (w.length > 3 && w.endsWith("es")) out.push(w.slice(0, -1), w.slice(0, -2));
  else if (w.length > 2 && w.endsWith("s")) out.push(w.slice(0, -1));
  return out;
}

export const sameWord = (a: string, b: string) => {
  const va = variants(a), vb = variants(b);
  return va.some((x) => vb.includes(x));
};

/** Distancia de edición (Damerau: una letra cambiada, sobrante, faltante o dos letras volteadas cuentan 1). */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return Math.min(d[a.length][b.length], max + 1);
}

/* ───────── Números en palabras ───────── */

const UNITS: Record<string, number> = {
  cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
  treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400,
  quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700,
  ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900,
};
const isDigits = (w: string) => /^\d+$/.test(w);
export const isNumberWord = (w: string) => w in UNITS || w === "mil" || w === "millon" || w === "millones" || isDigits(w);

/**
 * Lee un número desde la palabra `i`: "dos" → 2, "treinta y cinco" → 35, "dos mil quinientos" → 2500,
 * "20 mil" → 20000, "1500" → 1500, "mil" → 1000. Devuelve el valor y cuántas palabras usó, o null.
 */
export function readNumber(ws: string[], i = 0): { value: number; used: number } | null {
  let total = 0, group = 0, j = i, any = false;
  while (j < ws.length) {
    const w = ws[j];
    if (isDigits(w) && (!any || (group === 0 && /^mil|^millon/.test(ws[j - 1] ?? "")))) { group = Number(w); any = true; j++; continue; }
    if (w in UNITS) {
      if (any && group % 10 !== 0 && UNITS[w] < 10 && ws[j - 1] !== "y") break; // "dos tres" no es un número
      if (any && isDigits(ws[j - 1] ?? "")) break;
      group += UNITS[w]; any = true; j++; continue;
    }
    if (w === "y" && any && group >= 20 && group % 10 === 0 && ws[j + 1] && (UNITS[ws[j + 1]] ?? 99) < 10) { j++; continue; }
    if (w === "mil") { total += (any ? group || 1 : 1) * 1000; group = 0; any = true; j++; continue; }
    if (w === "millon" || w === "millones") { total = (total + (group || 1)) * 1_000_000; group = 0; any = true; j++; continue; }
    break;
  }
  if (!any) return null;
  return { value: total + group, used: j - i };
}

/**
 * Monto en pesos → centavos: "20 mil", "20.000", "$20000", "veinte mil", "20 lucas", "20k", "2 mil 500", "mil".
 * `bareThousands`: en el cobro "con 20" o "con 50" quiere decir miles (no hay billetes de 20 pesos).
 */
export function readAmount(text: string, opts: { bareThousands?: boolean } = {}): Cents | null {
  const ws = words(text.replace(/\$/g, " "));
  for (let i = 0; i < ws.length; i++) {
    if (!isNumberWord(ws[i])) continue;
    // "un gasto de 15 mil": el artículo no es el monto (sí en "un millón")
    if (["un", "una", "uno"].includes(ws[i]) && !["mil", "millon"].includes(ws[i + 1])) continue;
    const n = readNumber(ws, i);
    if (!n) continue;
    let pesos = n.value;
    const next = ws[i + n.used];
    if (next === "lucas" || next === "luca" || next === "k") pesos *= 1000;
    else if (opts.bareThousands && pesos > 0 && pesos < 200 && !ws.slice(i, i + n.used).includes("mil")) pesos *= 1000;
    if (pesos <= 0) return null;
    return pesos * 100;
  }
  return null;
}
