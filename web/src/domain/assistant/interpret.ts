/**
 * Intérprete por reglas del Ayudante: gratis, instantáneo y sin red. Convierte lo que el tendero
 * escribe o dicta ("dos leches alquería y un pan", "cóbrale con 20 mil", "quita el pan") en pasos
 * concretos sobre el carrito. Nada de esto toca la base de datos: el cobro siempre se confirma con un toque.
 */
import type { Cents } from "../money";
import { isExpenseCategory, type ExpenseCategory } from "../expenses";
import { pickBest, pickPerson, type CatalogItem, type Person } from "./match";
import { normalize, readAmount, readNumber, words } from "./text";

/** Más de esto en una sola línea pide confirmación (dictar "50" en vez de "5" pasa). */
export const BIG_QTY = 20;
export const MAX_QTY = 999;
export const MAX_TEXT = 300;

/* ───────── 1. Frases → intenciones ───────── */

export type Intent =
  | { kind: "add"; qty: number; query: string; explicitQty: boolean }
  | { kind: "remove"; qty: number | null; query: string }
  | { kind: "clear" }
  | { kind: "pay"; cash: Cents | "exact" | null }
  | { kind: "customer"; name: string; credit: boolean }
  | { kind: "expense"; amount: Cents | null; description: string; category: ExpenseCategory }
  | { kind: "question" };

const ADD_VERB = /^(?:(?:me\s+)?(?:agrega(?:le|r)?|anade|anadele|suma(?:le)?|pon(?:e|le)?|echa(?:le)?|mete(?:le)?|dame|deme|da(?:me)?|regala(?:me)?|vend[eo]|vendele|lleva|llevo|se\s+lleva|quiero|necesito|me\s+das|me\s+da|tambien|y\s+tambien|ademas|otro|otra)\s+)+/;
const REMOVE_VERB = /^(?:quita(?:le|r)?|saca(?:le|r)?|elimina(?:r)?|borra(?:r)?|retira(?:r)?|ya\s+no\s+(?:lleva|quiere)|no\s+lleva|sin)\s+/;
const CLEAR = /^(?:vac(?:ia|iar|ie)(?:\s+(?:el|la)\s+(?:carrito|venta|cuenta|canasta))?|borra(?:r)?\s+todo|quita(?:r)?\s+todo|limpia(?:r)?(?:\s+(?:el|la)\s+(?:carrito|venta))?|cancela(?:r)?\s+(?:la\s+)?venta|empez(?:ar|emos)\s+de\s+nuevo|nueva\s+venta)$/;
const PAY = /^(?:cobr(?:a|ar|ale|ele|ame)|cobrame|me\s+paga|paga|pago|pagan|pagaron|pago\s+con|recib(?:e|i|o)|recibele|con)\b/;
const EXACT = /\b(?:exacto|exacta|justo|justa|completo|sin\s+cambio(?:s)?|sin\s+vueltas)\b/;
const CUSTOMER = /^(?:(?:es\s+)?a\s+nombre\s+de|(?:es\s+)?para\s+(?=(?:dona|don|la\s+senora|el\s+senor|senora|senor|sra|sr)\b)|cliente(?:\s+es)?|el\s+cliente\s+es|la\s+cliente\s+es|ponle\s+(?:el\s+)?cliente|(?:se\s+lo\s+)?(?:fia(?:le|r)?|fiado\s+(?:a|para)|anota(?:le|selo)?\s+a)(?=\s))\s*/;
const CREDIT = /^(?:fia|fiado|anota)/;
const EXPENSE = /^(?:(?:registra(?:r)?|anota(?:r)?|apunta(?:r)?|pon(?:er)?)\s+)?(?:un\s+)?(?:gasto|gaste|gastamos|pague|pagamos|salida)\b\s*/;
const QUESTION = /^(?:cuanto|cuanta|cuantos|cuantas|que|quien|quienes|como|cual|cuales|donde|cuando|por\s*que|hay|tengo|me\s+debe|debe|dime|muestrame|ensename|ayuda|hola|buenas|buenos|gracias)\b/;
const FILLER = /\b(?:por\s+favor|porfa|porfis|si\s+senor|listo|bueno|ok|vale|ah|eh|pues|mijo|mija|vecino|vecina)\b/g;

const qtyWords: [RegExp, number][] = [[/^media\s+docena\s+(?:de\s+)?/, 6], [/^(?:una\s+)?docena\s+(?:de\s+)?/, 12], [/^(?:un\s+)?par\s+(?:de\s+)?/, 2]];

/** Parte el texto en frases: "dos leches y un pan, y cóbrale con 20 mil" → 3 frases. */
export function splitClauses(text: string): string[] {
  const t = normalize(text).replace(FILLER, " ").replace(/\s+/g, " ").trim();
  return t
    .split(/\s*(?:(?<!\d),|,(?!\d)|;|\.(?!\d)|\by\s+luego\b|\by\s+despues\b|\bluego\b|\bdespues\b|\bentonces\b)\s*/)
    .flatMap((c) => c.split(/\s+(?=a\s+nombre\s+de\b)/))
    .flatMap((c) => c.split(/\s+y\s+(?=\d|(?:un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|media|docena|par)\b|cobr|paga|quita|saca|vac|a\s+nombre|cliente|con\s|fia)/))
    .map((c) => c.trim().replace(/^y\s+/, ""))
    .filter(Boolean);
}

/** Cantidad al inicio ("3 pan", "tres panes", "media docena de huevos") o al final ("pan x3"). */
export function readQty(clause: string): { qty: number; rest: string; explicit: boolean } {
  let c = clause.replace(/^(?:x|por)\s*(?=\d)/, "");
  for (const [re, n] of qtyWords) if (re.test(c)) return { qty: n, rest: c.replace(re, ""), explicit: true };
  const ws = words(c);
  const n = readNumber(ws, 0);
  if (n && n.value > 0 && !ws.slice(0, n.used).includes("mil")) {
    let rest = ws.slice(n.used);
    if (rest[0] === "x" || rest[0] === "de") rest = rest.slice(1);
    // "un pan" es 1 sin decirlo explícito; "1 pan" o "dos panes" sí lo dicen
    const explicit = !["un", "una", "uno"].includes(ws[0]);
    return { qty: n.value, rest: rest.join(" "), explicit };
  }
  const tail = c.match(/^(.+?)\s*(?:x|por)\s*(\d{1,3})$/);
  if (tail) return { qty: Number(tail[2]), rest: tail[1], explicit: true };
  c = c.replace(/^(?:el|la|los|las)\s+/, "");
  return { qty: 1, rest: c, explicit: false };
}

const EXPENSE_WORDS: [RegExp, ExpenseCategory][] = [
  [/\b(?:bolsa|bolsas|aseo|jabon|escoba|trapero|papel|insumo|insumos|limpieza|detergente|cloro|servilleta)/, "insumos"],
  [/\b(?:luz|agua|gas|internet|energia|recibo|telefono|celular|plan|servicio|servicios|acueducto)\b/, "servicios"],
  [/\b(?:arriendo|alquiler|renta)\b/, "arriendo"],
  [/\b(?:domicilio|domicilios|taxi|transporte|flete|pasaje|gasolina|moto|bus|mototaxi)\b/, "transporte"],
  [/\b(?:sueldo|quincena|ayudante|empleado|empleada|jornal|dia\s+de|pago\s+a|nomina)\b/, "personal"],
  [/\b(?:arreglo|reparacion|mantenimiento|plomero|electricista|nevera|pintura)\b/, "mantenimiento"],
];
export function guessExpenseCategory(text: string): ExpenseCategory {
  const t = normalize(text);
  for (const [re, c] of EXPENSE_WORDS) if (re.test(t)) return c;
  return "otro";
}

function parseExpense(t: string): Intent {
  const amount = readAmount(t);
  // Descripción: lo que va después de "en", "de" o "para" que no sea el monto
  const m = t.replace(EXPENSE, "").match(/(?:\ben\b|\bde\b|\bpara\b|\bpor\b)\s+(?!\d)([a-z].*)$/);
  let description = (m?.[1] ?? "").replace(/^(?:la|el|los|las|un|una)\s+/, "").replace(/\b(?:mil|lucas|pesos)\b/g, "").trim();
  if (description.length < 3) description = "";
  const category = guessExpenseCategory(t);
  return { kind: "expense", amount, description: description ? description[0].toUpperCase() + description.slice(1) : "", category: isExpenseCategory(category) ? category : "otro" };
}

/** Una frase → una intención. */
export function parseClause(clause: string): Intent {
  let c = normalize(clause).replace(FILLER, " ").replace(/\s+/g, " ").trim();
  if (!c) return { kind: "question" };
  if (CLEAR.test(c)) return { kind: "clear" };
  if (EXPENSE.test(c) && /\d|mil|lucas/.test(c)) return parseExpense(c);
  if (QUESTION.test(c)) return { kind: "question" };
  const cust = c.match(CUSTOMER);
  if (cust) {
    const name = c.slice(cust[0].length).trim();
    if (name) return { kind: "customer", name, credit: CREDIT.test(c) };
  }
  if (PAY.test(c)) {
    if (EXACT.test(c)) return { kind: "pay", cash: "exact" };
    const cash = readAmount(c, { bareThousands: true });
    // "con 2 panes" no es un pago: "con" solo cuenta si lo que sigue es plata
    if (/^con\b/.test(c) && !cash) return { kind: "question" };
    return { kind: "pay", cash };
  }
  const rm = c.match(REMOVE_VERB);
  if (rm) {
    const rest = c.slice(rm[0].length);
    if (/^(?:todo|toda|todos)$/.test(rest)) return { kind: "clear" };
    const q = readQty(rest);
    return { kind: "remove", qty: q.explicit || /^(?:un|una|uno)\b/.test(rest) ? q.qty : null, query: q.rest };
  }
  c = c.replace(ADD_VERB, "");
  const q = readQty(c);
  if (!q.rest.trim()) return { kind: "question" };
  return { kind: "add", qty: q.qty, query: q.rest.trim(), explicitQty: q.explicit };
}

export function parseCommand(text: string): Intent[] {
  const t = text.slice(0, MAX_TEXT);
  // Una pregunta se manda completa (la "y" de "¿cuánto vendí hoy y ayer?" no parte nada)
  if (/\?/.test(t) || QUESTION.test(normalize(t))) return [{ kind: "question" }];
  return splitClauses(t).map(parseClause);
}

/* ───────── 2. Intenciones → pasos sobre la tienda ───────── */

export type Option = { id: number; name: string; price: number };
export type Step =
  | { kind: "add"; productId: number; name: string; qty: number; price: number }
  | { kind: "confirm_add"; productId: number; name: string; qty: number; price: number }
  | { kind: "choose"; query: string; qty: number; options: Option[] }
  | { kind: "not_found"; query: string }
  | { kind: "remove"; productId: number; name: string; qty: number | null }
  | { kind: "remove_missing"; query: string }
  | { kind: "clear" }
  | { kind: "customer"; customerId: number; name: string; credit: boolean }
  | { kind: "choose_customer"; query: string; options: Person[]; credit: boolean }
  | { kind: "customer_missing"; query: string }
  | { kind: "pay"; cash: Cents | "exact" | null }
  | { kind: "expense"; amount: Cents | null; description: string; category: ExpenseCategory }
  | { kind: "ask" }; // las reglas no lo resuelven: consulta al servidor (reglas de consulta o IA)

export interface Context {
  products: CatalogItem[];
  customers?: Person[];
  /** Líneas del carrito (para "quita el pan"). */
  cart?: { productId: number; quantity: number }[];
}

const opt = (p: CatalogItem): Option => ({ id: p.id, name: p.name, price: p.price });

export function resolve(intents: Intent[], ctx: Context): Step[] {
  const steps: Step[] = [];
  for (const it of intents) {
    switch (it.kind) {
      case "question": steps.push({ kind: "ask" }); break;
      case "clear": steps.push({ kind: "clear" }); break;
      case "pay": steps.push({ kind: "pay", cash: it.cash }); break;
      case "expense": steps.push({ ...it }); break;
      case "customer": {
        const m = pickPerson(it.name, ctx.customers ?? []);
        if (m.kind === "one") steps.push({ kind: "customer", customerId: m.item.id, name: m.item.name, credit: it.credit });
        else if (m.kind === "many") steps.push({ kind: "choose_customer", query: it.name, options: m.options.map(({ id, name }) => ({ id, name })), credit: it.credit });
        else steps.push({ kind: "customer_missing", query: it.name });
        break;
      }
      case "remove": {
        const inCart = new Set((ctx.cart ?? []).map((l) => l.productId));
        const m = pickBest(it.query, ctx.products.filter((p) => inCart.has(p.id)));
        if (m.kind === "one") steps.push({ kind: "remove", productId: m.item.id, name: m.item.name, qty: it.qty });
        else if (m.kind === "many") steps.push({ kind: "remove", productId: m.options[0].id, name: m.options[0].name, qty: it.qty });
        else steps.push({ kind: "remove_missing", query: it.query });
        break;
      }
      case "add": {
        const qty = Math.min(it.qty, MAX_QTY);
        const m = pickBest(it.query, ctx.products);
        if (m.kind === "one") {
          const s = { productId: m.item.id, name: m.item.name, qty, price: m.item.price };
          steps.push(qty > BIG_QTY ? { kind: "confirm_add", ...s } : { kind: "add", ...s });
        } else if (m.kind === "many") steps.push({ kind: "choose", query: it.query, qty, options: m.options.map(opt) });
        else steps.push({ kind: "not_found", query: it.query });
        break;
      }
    }
  }
  // Nada reconocible (ni producto ni cantidad dicha): es una consulta o algo que la IA debe intentar
  const onlyMisses = steps.length > 0 && steps.every((s) => s.kind === "not_found");
  const saidQty = intents.some((i) => i.kind === "add" && i.explicitQty);
  if (onlyMisses && !saidQty) return [{ kind: "ask" }];
  // Una frase rara en medio de un pedido no manda todo a la IA: se dice qué no se encontró
  if (steps.some((s) => s.kind === "ask") && steps.some((s) => s.kind !== "ask")) return steps.filter((s) => s.kind !== "ask");
  return steps;
}

/** Atajo: texto → pasos. */
export function interpret(text: string, ctx: Context): Step[] {
  return resolve(parseCommand(text), ctx);
}

/* ───────── 3. Consultas que se responden sin IA (en el servidor) ───────── */

export type Query =
  | { tool: "ventas"; range: "hoy" | "7d" | "30d" | "mes" }
  | { tool: "stock_bajo" }
  | { tool: "fiado"; name: string | null };

export function parseQuery(text: string): Query | null {
  const t = normalize(text);
  if (/\b(?:agota|agotad|acaban?do|stock\s+bajo|poco\s+stock|bajo\s+de\s+stock|por\s+acabarse|que\s+(?:me\s+)?falta|que\s+(?:hay\s+que|debo|toca)\s+(?:pedir|comprar|surtir)|que\s+pido|surtir)/.test(t)) return { tool: "stock_bajo" };
  const debt = t.match(/\b(?:cuanto\s+(?:me\s+)?debe|que\s+debe|deuda\s+de|fiado\s+de|cuenta\s+de|saldo\s+de)\s+(.+)$/);
  if (debt) {
    const name = debt[1].replace(/\b(?:hoy|todavia|aun|ahora)\b/g, "").trim();
    return { tool: "fiado", name: name || null };
  }
  if (/\b(?:quien(?:es)?\s+(?:me\s+)?deben?|cuanto\s+me\s+deben|por\s+cobrar|cuanto\s+(?:hay\s+)?fiado|cartera)\b/.test(t)) return { tool: "fiado", name: null };
  if (/\b(?:vend|venta|ventas|facture|facturamos|hice\s+hoy|llevamos\s+hoy|cuanto\s+llevo)/.test(t)) {
    const range = /\b(?:mes)\b/.test(t) ? "mes" : /\b(?:30\s+dias|treinta\s+dias)\b/.test(t) ? "30d" : /\b(?:semana|7\s+dias|siete\s+dias)\b/.test(t) ? "7d" : "hoy";
    // "ayer", "año", fechas sueltas: mejor la IA (o decir que no se entiende)
    if (/\b(?:ayer|ano|anoche|lunes|martes|miercoles|jueves|viernes|sabado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/.test(t)) return null;
    return { tool: "ventas", range };
  }
  return null;
}
