/**
 * Búsqueda difusa de productos y clientes para el Ayudante (pura). Entiende plurales, tildes,
 * errores de tipeo pequeños, prefijos ("alq" → Alquería) y los alias que el admin le pone a cada producto.
 */
import { editDistance, normalize, sameWord, words } from "./text";

export type CatalogItem = { id: number; name: string; aliases?: string[] | null; price: number; stock: number };
export type Person = { id: number; name: string };

/** Palabras que no ayudan a encontrar un producto. */
const STOP = new Set(["de", "del", "la", "el", "los", "las", "lo", "un", "una", "unos", "unas", "por", "para", "con", "y", "en", "a", "al", "me", "le", "les", "favor", "porfa", "mas", "otro", "otra", "otros", "otras", "tambien"]);
/** Unidades que se dicen completas y se escriben abreviadas en el nombre. */
const UNIT: Record<string, string> = { litro: "l", litros: "l", lt: "l", lts: "l", kilo: "kg", kilos: "kg", kl: "kg", gramos: "g", gr: "g", grs: "g", mililitros: "ml", libra: "lb", libras: "lb" };
/** Palabras del nombre que no cuentan para "qué tanto del nombre dijo" (números, tamaños). */
const FILLER = new Set(["g", "kg", "ml", "l", "lb", "x", "und", "unid", "cc", "oz", "pet", "de", "del", "la", "el", "con", "y", "en", "sab"]);

export function queryWords(q: string): string[] {
  return words(q).map((w) => UNIT[w] ?? w).filter((w) => !STOP.has(w));
}
const nameWords = (n: string) => words(n).map((w) => UNIT[w] ?? w);
const content = (ws: string[]) => ws.filter((w) => !FILLER.has(w) && !/^\d/.test(w));

/** Qué tan bien una palabra dicha coincide con una del nombre: 1 igual, 0,8 prefijo, 0,7 un error de tipeo. */
function wordScore(q: string, n: string): number {
  if (sameWord(q, n)) return 1;
  if (/^\d/.test(q) || /^\d/.test(n)) return 0; // los números solo valen exactos
  if (q.length >= 3 && n.startsWith(q)) return 0.8;
  if (n.length >= 4 && q.startsWith(n)) return 0.6; // "cerveza" ↔ "CERVE"
  if (q.length >= 4 && n.length >= 4) {
    const d = editDistance(q, n, 2);
    if (d <= (q.length >= 7 ? 2 : 1)) return 0.7;
  }
  return 0;
}

export type Scored<T> = { item: T; quality: number; coverage: number; alias: boolean };

/**
 * Puntaje de cada candidato. `quality` = qué tan bien coincide cada palabra dicha (todas deben coincidir);
 * `coverage` = qué parte del nombre se dijo (desempata "Leche Alquería" frente a "Leche Alquería deslactosada").
 */
export function scoreItems<T extends { name: string; aliases?: string[] | null }>(query: string, items: T[]): Scored<T>[] {
  const qw = queryWords(query);
  const qn = qw.join(" ");
  if (!qw.length) return [];
  const out: Scored<T>[] = [];
  for (const item of items) {
    // Alias exacto ("pan" → Pan tajado Bimbo): gana sobre todo lo demás
    const aliasHit = (item.aliases ?? []).some((a) => {
      const aw = queryWords(a);
      return aw.length === qw.length && aw.every((w, i) => sameWord(w, qw[i]));
    });
    if (aliasHit) { out.push({ item, quality: 2, coverage: 1, alias: true }); continue; }
    const nw = nameWords(item.name);
    let sum = 0, ok = true;
    const used = new Set<number>();
    for (const w of qw) {
      let best = 0, at = -1;
      nw.forEach((n, i) => { const s = wordScore(w, n); if (s > best) { best = s; at = i; } });
      if (!best) { ok = false; break; }
      sum += best;
      used.add(at);
    }
    if (!ok) continue;
    const cw = content(nw);
    const covered = nw.filter((n, i) => used.has(i) && cw.includes(n)).length;
    const exactName = content(nw).join(" ") === content(qw).join(" ") || normalize(item.name) === qn;
    out.push({ item, quality: sum / qw.length + (exactName ? 0.5 : 0), coverage: cw.length ? covered / cw.length : 1, alias: false });
  }
  return out.sort((a, b) => b.quality - a.quality || b.coverage - a.coverage || a.item.name.length - b.item.name.length);
}

export type MatchResult<T> =
  | { kind: "one"; item: T }
  | { kind: "many"; options: T[] }
  | { kind: "none" };

/**
 * Decide si hay un ganador claro. Con varias coincidencias igual de buenas se ofrecen opciones para tocar
 * (máx. `max`) en vez de adivinar: un producto equivocado es plata mal cobrada.
 */
export function pickBest<T extends { name: string; aliases?: string[] | null }>(query: string, items: T[], max = 6): MatchResult<T> {
  const scored = scoreItems(query, items);
  if (!scored.length) return { kind: "none" };
  const top = scored[0];
  const tier = scored.filter((s) => Math.abs(s.quality - top.quality) < 0.01);
  if (top.alias && tier.length === 1) return { kind: "one", item: top.item };
  if (tier.length === 1 && (scored.length === 1 || top.quality - scored[1].quality >= 0.15)) return { kind: "one", item: top.item };
  if (tier.length > 1 && top.coverage - tier[1].coverage >= 0.15) return { kind: "one", item: top.item };
  if (tier.length === 1 && scored.length > 1) {
    // Un solo candidato con la mejor coincidencia por poco margen: se acepta si cubre el nombre mucho mejor
    if (top.coverage - scored[1].coverage >= 0.15) return { kind: "one", item: top.item };
  }
  const opts = (tier.length >= 2 ? tier : scored).slice(0, max).map((s) => s.item);
  return opts.length === 1 ? { kind: "one", item: opts[0] } : { kind: "many", options: opts };
}

/** Tratamientos que se dicen antes del nombre del cliente. */
const HONORIFIC = /^(?:(?:a|al|la|el|para)\s+)?(?:dona|don|senora|senor|sra|sr|seno|vecina|vecino|mi\s+amiga|mi\s+amigo|la\s+senora|el\s+senor|profe|profesora|profesor)\s+/;

export function cleanPersonName(s: string): string {
  let n = normalize(s);
  for (let i = 0; i < 2; i++) n = n.replace(HONORIFIC, "");
  return n.replace(/^(?:a|al|la|el|para)\s+/, "").trim();
}

/** Cliente por nombre o apodo parcial ("luz" → Luz Dary Gómez). */
export function pickPerson<T extends Person>(query: string, people: T[]): MatchResult<T> {
  const q = cleanPersonName(query);
  if (!q) return { kind: "none" };
  return pickBest(q, people.map((p) => ({ ...p, aliases: null })), 6) as MatchResult<T>;
}
