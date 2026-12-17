import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, asc, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { can } from "@/domain/permissions";
import { formatMoney } from "@/domain/money";
import { EXPENSE_CATEGORIES, isExpenseCategory, type ExpenseCategory } from "@/domain/expenses";
import { pickPerson, scoreItems } from "@/domain/assistant/match";
import { MAX_QTY, type Query } from "@/domain/assistant/interpret";
import type { SessionUser } from "./auth";
import { creditAccount, listReceivables, receivablesSummary } from "./credit";
import { dashboardRange, lowStockAndCash, lowStockCount, type Range } from "./reports";
import { SlidingWindow } from "./rate-limit";
import { BizError } from "./errors";

/** Modelo del respaldo con IA: el Haiku vigente (barato y rápido para comandos y consultas cortas). */
export const AI_MODEL = "claude-haiku-5-5";
/** Tope de comandos con IA por tienda y por día (hora de Bogotá). Las reglas no cuentan. */
export const AI_DAILY_LIMIT = 300;
const MAX_TOOL_ROUNDS = 4;
const TZ = "America/Bogota";

export type AssistantContext = "pos" | "inicio";
export type DraftLine = { productId: number; name: string; qty: number; price: number };
export type ExpenseDraft = { amount: number; description: string; category: ExpenseCategory };
export type AssistantReply = {
  reply: string;
  source: "rules" | "ai" | "off" | "limit";
  logId: number | null;
  lines?: DraftLine[];
  expense?: ExpenseDraft;
  link?: { href: string; label: string };
};

/** La clave solo se lee del entorno; nunca se escribe ni se imprime. */
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY?.trim();

/* ───────── Límites ───────── */

const g = globalThis as unknown as { mtAssistLimiter?: SlidingWindow; mtAssistLogLimiter?: SlidingWindow };
/** Consultas al servidor (reglas de consulta o IA) por usuario: 15 por minuto. */
const askLimiter = (g.mtAssistLimiter ??= new SlidingWindow(15, 60_000, 5_000, Date.now));
/** Registros de comandos resueltos en el navegador: 90 por minuto (no cuestan, pero no se deja llenar la tabla). */
const logLimiter = (g.mtAssistLogLimiter ??= new SlidingWindow(90, 60_000, 5_000, Date.now));

function take(limiter: SlidingWindow, user: SessionUser) {
  const key = String(user.id);
  if (!limiter.check(key).allowed) throw new BizError("rate_limited", "Vas muy rápido con el Ayudante. Espera un momento e intenta de nuevo.");
  limiter.hit(key);
}
export const takeAsk = (u: SessionUser) => take(askLimiter, u);
export const takeLog = (u: SessionUser) => take(logLimiter, u);

/** Comandos con IA de hoy en la tienda (para el tope diario). */
export async function aiUsedToday(): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.assistantLog)
    .where(and(eq(schema.assistantLog.source, "ai"), gte(schema.assistantLog.createdAt, sql`(date_trunc('day', now() at time zone ${TZ}) at time zone ${TZ})`)));
  return Number(r?.n ?? 0);
}

/* ───────── Bitácora ───────── */

export type LogEntry = {
  context: AssistantContext; text: string; source: AssistantReply["source"]; intent: string | null; outcome: string;
  tools?: string[]; inputTokens?: number; outputTokens?: number; cacheReadTokens?: number; latencyMs?: number;
};
export async function logCommand(user: SessionUser, e: LogEntry): Promise<number> {
  const [row] = await db
    .insert(schema.assistantLog)
    .values({
      userId: user.id, userName: user.name, context: e.context, text: e.text.slice(0, 300), source: e.source, intent: e.intent?.slice(0, 60) ?? null,
      tools: e.tools?.length ? e.tools : null, inputTokens: e.inputTokens ?? 0, outputTokens: e.outputTokens ?? 0,
      cacheReadTokens: e.cacheReadTokens ?? 0, latencyMs: e.latencyMs ?? null, outcome: e.outcome,
    })
    .returning({ id: schema.assistantLog.id });
  return row.id;
}

export const OUTCOMES = ["applied", "confirmed", "corrected", "cancelled"] as const;
export type Outcome = (typeof OUTCOMES)[number];
/** Solo quien dio el comando marca cómo terminó (confirmó, corrigió o canceló). */
export async function setOutcome(user: SessionUser, id: number, outcome: Outcome) {
  await db
    .update(schema.assistantLog)
    .set({ outcome, updatedAt: sql`now()` })
    .where(and(eq(schema.assistantLog.id, id), eq(schema.assistantLog.userId, user.id)));
}

/* ───────── Herramientas (envuelven funciones existentes, con los permisos del usuario) ───────── */

const RANGE_LABEL: Record<Range, string> = { hoy: "hoy", "7d": "los últimos 7 días", "30d": "los últimos 30 días", mes: "este mes" };

async function salesSummary(user: SessionUser, range: Range) {
  if (!can(user.role, "report.view")) return { error: "Este usuario no tiene permiso para ver las ventas de la tienda." };
  const d = await dashboardRange(can(user.role, "sale.view_all") ? null : user.id, range);
  return {
    periodo: RANGE_LABEL[range], desde: d.from, hasta: d.to,
    ventas_netas: formatMoney(d.cur.net), numero_ventas: d.cur.count, ticket_promedio: formatMoney(d.cur.count ? Math.round(d.cur.net / d.cur.count) : 0),
    margen_bruto: formatMoney(d.cur.margin), gastos_aprobados: formatMoney(d.expenses.cur.approved), utilidad: formatMoney(d.expenses.profit),
    periodo_anterior_ventas_netas: formatMoney(d.prev.net),
    por_metodo: d.byMethod.filter((m) => m.total > 0).map((m) => `${m.name}: ${formatMoney(m.total)}`),
    mas_vendidos: d.top.slice(0, 3).map((t) => `${t.name} (${t.qty} und, ${formatMoney(t.total)})`),
    fiado_por_cobrar: formatMoney(d.credit.total),
    _net: d.cur.net, _count: d.cur.count, _prev: d.prev.net,
  };
}

async function lowStock() {
  const [{ lowStock: items }, total] = await Promise.all([lowStockAndCash(), lowStockCount()]);
  return { total_bajo_minimo: total, productos: items.map((p) => ({ nombre: p.name, stock: p.stock, minimo: p.minStock })) };
}

/** Fiado: solo nombre y saldos (nunca cédula ni teléfono — Ley 1581). */
async function creditInfo(user: SessionUser, name: string | null) {
  if (!can(user.role, "credit.collect") && !can(user.role, "credit.sell") && !can(user.role, "report.view")) {
    return { error: "Este usuario no tiene permiso para ver el fiado." };
  }
  if (!name) {
    const [sum, debtors] = await Promise.all([receivablesSummary(), listReceivables()]);
    return {
      total_por_cobrar: formatMoney(sum.total), clientes_que_deben: sum.count,
      mayores_deudores: debtors.slice(0, 5).map((d) => ({ nombre: d.name, debe: formatMoney(d.balance) })),
    };
  }
  const people = await db
    .select({ id: schema.customers.id, name: schema.customers.name, balance: schema.customers.creditBalance, limit: schema.customers.creditLimit, enabled: schema.customers.creditEnabled })
    .from(schema.customers)
    .where(eq(schema.customers.active, true))
    .orderBy(asc(schema.customers.name));
  const m = pickPerson(name, people);
  if (m.kind === "none") return { encontrado: false, mensaje: `No hay un cliente que se llame «${name}».` };
  if (m.kind === "many") {
    return { encontrado: false, varios: m.options.slice(0, 5).map((p) => ({ nombre: p.name, debe: formatMoney(people.find((x) => x.id === p.id)?.balance ?? 0) })) };
  }
  const c = people.find((x) => x.id === m.item.id)!;
  const moves = await creditAccount(c.id, 5);
  const TYPE: Record<string, string> = { sale: "fiado", payment: "abono", void: "anulación", return: "devolución" };
  return {
    encontrado: true, nombre: c.name, debe: formatMoney(c.balance), fiado_activo: c.enabled, cupo: formatMoney(c.limit),
    disponible: formatMoney(Math.max(0, c.limit - c.balance)),
    ultimos_movimientos: moves.map((x) => `${new Date(x.createdAt).toLocaleDateString("es-CO", { timeZone: TZ, day: "numeric", month: "short" })} ${TYPE[x.type] ?? x.type} ${formatMoney(x.amount)}`),
    _balance: c.balance, _name: c.name,
  };
}

async function activeCatalog() {
  return db
    .select({ id: schema.products.id, name: schema.products.name, aliases: schema.products.aliases, price: schema.products.price, stock: schema.products.stock })
    .from(schema.products)
    .where(eq(schema.products.active, true));
}

/* ───────── Consultas resueltas por reglas (sin IA) ───────── */

const strip = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith("_")));

export async function answerQuery(user: SessionUser, q: Query): Promise<{ reply: string; intent: string; link?: AssistantReply["link"] }> {
  if (q.tool === "ventas") {
    const s = await salesSummary(user, q.range);
    if ("error" in s) return { reply: "No tienes permiso para ver las ventas de la tienda. Pídeselo al administrador.", intent: "query:ventas" };
    const diff = s._prev ? Math.round(((s._net - s._prev) / Math.abs(s._prev)) * 100) : null;
    const vs = diff === null ? "" : ` (${diff >= 0 ? "+" : ""}${diff} % frente al período anterior)`;
    const top = s.mas_vendidos.length ? ` Lo que más sale: ${s.mas_vendidos.slice(0, 2).join(", ")}.` : "";
    return {
      reply: s._count
        ? `${q.range === "hoy" ? "Hoy" : `En ${s.periodo}`} llevas ${s.ventas_netas} en ${s._count} ${s._count === 1 ? "venta" : "ventas"}${vs}. Ticket promedio ${s.ticket_promedio}.${top}`
        : `${q.range === "hoy" ? "Hoy" : `En ${s.periodo}`} todavía no hay ventas.`,
      intent: "query:ventas", link: { href: q.range === "hoy" ? "/?r=hoy" : `/?r=${q.range}`, label: "Ver el resumen" },
    };
  }
  if (q.tool === "stock_bajo") {
    const s = await lowStock();
    if (!s.total_bajo_minimo) return { reply: "Nada se está agotando: todo está por encima del mínimo. 👌", intent: "query:stock" };
    const list = s.productos.slice(0, 6).map((p) => `${p.nombre} (${p.stock})`).join(", ");
    return { reply: `Hay ${s.total_bajo_minimo} ${s.total_bajo_minimo === 1 ? "producto" : "productos"} en el mínimo o por debajo: ${list}${s.total_bajo_minimo > 6 ? "…" : "."}`, intent: "query:stock", link: { href: "/inventario", label: "Ver inventario" } };
  }
  const f = await creditInfo(user, q.name);
  if ("error" in f) return { reply: "No tienes permiso para ver el fiado.", intent: "query:fiado" };
  if (!q.name) {
    const r = f as { total_por_cobrar: string; clientes_que_deben: number; mayores_deudores: { nombre: string; debe: string }[] };
    if (!r.clientes_que_deben) return { reply: "Nadie te debe: no hay fiado por cobrar. 🙌", intent: "query:fiado" };
    return { reply: `Te deben ${r.total_por_cobrar} entre ${r.clientes_que_deben} ${r.clientes_que_deben === 1 ? "cliente" : "clientes"}. Los que más: ${r.mayores_deudores.map((d) => `${d.nombre} ${d.debe}`).join(", ")}.`, intent: "query:fiado", link: { href: "/clientes", label: "Ver clientes" } };
  }
  if ("varios" in f && f.varios) return { reply: `Hay varios clientes con ese nombre: ${f.varios.map((v) => `${v.nombre} (debe ${v.debe})`).join(", ")}. ¿Cuál?`, intent: "query:fiado" };
  if (!f.encontrado) return { reply: `No encontré un cliente que se llame «${q.name}».`, intent: "query:fiado" };
  const c = f as { nombre: string; debe: string; cupo: string; disponible: string; fiado_activo: boolean; _balance: number };
  return {
    reply: c._balance > 0
      ? `${c.nombre} debe ${c.debe}.${c.fiado_activo ? ` Cupo ${c.cupo}, le quedan ${c.disponible}.` : " No tiene fiado activo."}`
      : `${c.nombre} no debe nada.${c.fiado_activo ? ` Tiene cupo de ${c.cupo}.` : ""}`,
    intent: "query:fiado", link: { href: "/clientes", label: "Ver clientes" },
  };
}

/* ───────── Respaldo con Claude (tool use) ───────── */

const SYSTEM = `Eres "el Ayudante" de MiTiendita, un punto de venta para tiendas de barrio en Colombia.
Hablas con el tendero o su cajero. Respondes en español colombiano, cálido y MUY corto (1 a 3 frases, sin listas largas ni markdown).

Reglas:
- Los datos de la tienda solo salen de las herramientas. Nunca inventes precios, ventas, stock ni deudas.
- Tú NO cobras, NO fías, NO registras nada en la base de datos. Puedes proponer líneas de carrito o un borrador de gasto; la persona los confirma con un toque en la pantalla.
- Si te piden cobrar, fiar, abonar, anular o devolver, explica en una frase que eso se confirma en la pantalla (botón Cobrar, o el cliente en Clientes) y no lo prometas como hecho.
- Para agregar productos: usa buscar_producto y luego proponer_lineas con los ids exactos. Si hay varias opciones parecidas, pregunta cuál en vez de adivinar.
- Cantidades mayores a 20 o montos raros: confírmalos en tu respuesta.
- Si una herramienta dice que no hay permiso, dilo con amabilidad.
- Montos en pesos colombianos con punto de miles (ej. $20.000).
- Nunca pidas ni repitas cédulas ni teléfonos de clientes.
- Si la pregunta no tiene que ver con la tienda, responde en una frase que solo ayudas con la tienda.`;

type ToolCtx = { user: SessionUser; context: AssistantContext; lines: DraftLine[]; expense?: ExpenseDraft };

const obj = (properties: Record<string, unknown>, required: string[]) => ({ type: "object" as const, properties, required, additionalProperties: false });

function toolsFor(user: SessionUser, context: AssistantContext): Anthropic.Tool[] {
  const t: Anthropic.Tool[] = [
    { name: "buscar_producto", description: "Busca productos de la tienda por nombre o alias (tolera plurales y errores). Devuelve hasta 6 con id, nombre, precio y stock.", strict: true, input_schema: obj({ consulta: { type: "string", description: "Lo que dijo la persona, ej. 'leche alqueria'" } }, ["consulta"]) },
    { name: "productos_stock_bajo", description: "Productos en su stock mínimo o por debajo (lo que se está agotando).", strict: true, input_schema: obj({}, []) },
  ];
  if (context === "pos" && can(user.role, "sale.create")) {
    t.push({
      name: "proponer_lineas",
      description: "Propone líneas para el carrito de la venta actual. Solo es un borrador que la persona confirma con un toque; no cobra ni guarda nada.",
      strict: true,
      input_schema: obj({ lineas: { type: "array", items: obj({ producto_id: { type: "integer" }, cantidad: { type: "integer" } }, ["producto_id", "cantidad"]) } }, ["lineas"]),
    });
  }
  if (can(user.role, "report.view")) {
    t.push({ name: "consultar_ventas", description: "Resumen de ventas de la tienda: ventas netas, número de ventas, ticket promedio, margen, gastos, utilidad, métodos de pago y más vendidos.", strict: true, input_schema: obj({ periodo: { type: "string", enum: ["hoy", "7d", "30d", "mes"] } }, ["periodo"]) });
  }
  if (can(user.role, "credit.collect") || can(user.role, "credit.sell") || can(user.role, "report.view")) {
    t.push({ name: "consultar_fiado", description: "Cuánto debe un cliente (saldo, cupo, últimos movimientos). Con cliente vacío devuelve el total por cobrar y los mayores deudores.", strict: true, input_schema: obj({ cliente: { type: "string", description: "Nombre o parte del nombre; vacío para el resumen" } }, ["cliente"]) });
  }
  if (can(user.role, "expense.create")) {
    t.push({
      name: "borrador_gasto",
      description: "Prepara un borrador de gasto de la tienda (bolsas, servicios, domicilio…). La persona lo revisa y lo registra con un toque.",
      strict: true,
      input_schema: obj({
        monto_pesos: { type: "integer", description: "Monto en pesos, ej. 15000" },
        descripcion: { type: "string" },
        categoria: { type: "string", enum: EXPENSE_CATEGORIES.map((c) => c.id) },
      }, ["monto_pesos", "descripcion", "categoria"]),
    });
  }
  return t;
}

async function runTool(name: string, input: Record<string, unknown>, ctx: ToolCtx): Promise<unknown> {
  switch (name) {
    case "buscar_producto": {
      const items = await activeCatalog();
      const scored = scoreItems(String(input.consulta ?? ""), items).slice(0, 6);
      if (!scored.length) return { resultados: [], mensaje: "No hay productos parecidos." };
      return { resultados: scored.map((s) => ({ id: s.item.id, nombre: s.item.name, precio: formatMoney(s.item.price), stock: s.item.stock })) };
    }
    case "productos_stock_bajo":
      return lowStock();
    case "proponer_lineas": {
      if (ctx.context !== "pos" || !can(ctx.user.role, "sale.create")) return { error: "No disponible aquí." };
      const want = Array.isArray(input.lineas) ? (input.lineas as { producto_id: number; cantidad: number }[]) : [];
      const items = new Map((await activeCatalog()).map((p) => [p.id, p]));
      const ok: DraftLine[] = [], bad: number[] = [];
      for (const l of want.slice(0, 20)) {
        const p = items.get(Number(l.producto_id));
        const qty = Math.trunc(Number(l.cantidad));
        if (!p || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) { bad.push(Number(l.producto_id)); continue; }
        ok.push({ productId: p.id, name: p.name, qty, price: p.price });
      }
      ctx.lines = ok;
      return { borrador: ok.map((l) => `${l.qty} × ${l.name} (${formatMoney(l.price)} c/u)`), ids_invalidos: bad, nota: "Se muestra como borrador; la persona lo confirma." };
    }
    case "consultar_ventas": {
      const r = String(input.periodo);
      const range: Range = r === "7d" || r === "30d" || r === "mes" ? r : "hoy";
      const s = await salesSummary(ctx.user, range);
      return strip(s);
    }
    case "consultar_fiado": {
      const f = await creditInfo(ctx.user, String(input.cliente ?? "").trim() || null);
      return strip(f);
    }
    case "borrador_gasto": {
      if (!can(ctx.user.role, "expense.create")) return { error: "Sin permiso para registrar gastos." };
      const pesos = Math.trunc(Number(input.monto_pesos));
      if (!Number.isSafeInteger(pesos) || pesos <= 0 || pesos > 99_999_999) return { error: "Monto no válido." };
      const category = isExpenseCategory(input.categoria) ? input.categoria : "otro";
      ctx.expense = { amount: pesos * 100, description: String(input.descripcion ?? "").slice(0, 200), category };
      return { borrador: `${formatMoney(pesos * 100)} · ${ctx.expense.description} · ${category}`, nota: "La persona lo registra con un toque." };
    }
    default:
      return { error: `Herramienta desconocida: ${name}` };
  }
}

export type HistoryTurn = { role: "user" | "assistant"; text: string };

/**
 * Pregunta a Claude con herramientas. El modelo solo lee y propone: nada de lo que hace aquí escribe en la BD.
 * Se le manda lo mínimo: la frase, unas pocas frases anteriores y lo que devuelven las herramientas.
 */
export async function askAI(user: SessionUser, text: string, context: AssistantContext, history: HistoryTurn[]) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 25_000 });
  const tools = toolsFor(user, context);
  const ctx: ToolCtx = { user, context, lines: [] };
  const today = new Date().toLocaleDateString("es-CO", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const messages: Anthropic.MessageParam[] = [];
  for (const h of history.slice(-6)) {
    const t = h.text.trim().slice(0, 300);
    if (!t) continue;
    if (!messages.length && h.role !== "user") continue;
    messages.push({ role: h.role, content: t });
  }
  messages.push({ role: "user", content: text });

  const usage = { input: 0, output: 0, cacheRead: 0 };
  const called: string[] = [];
  let reply = "";
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const res = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 4096,
      output_config: { effort: "low" },
      system: [
        { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Pantalla: ${context === "pos" ? "Vender (carrito abierto)" : "Inicio"}. Rol: ${user.role}. Hoy es ${today}.` },
      ],
      tools,
      messages,
    });
    usage.input += res.usage.input_tokens;
    usage.output += res.usage.output_tokens;
    usage.cacheRead += res.usage.cache_read_input_tokens ?? 0;
    if (res.stop_reason === "refusal") { reply = "Con eso no te puedo ayudar. Pregúntame algo de la tienda."; break; }
    const textOut = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join(" ").trim();
    if (res.stop_reason !== "tool_use") { reply = textOut; break; }
    messages.push({ role: "assistant", content: res.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const b of res.content) {
      if (b.type !== "tool_use") continue;
      called.push(b.name);
      try {
        const out = await runTool(b.name, (b.input ?? {}) as Record<string, unknown>, ctx);
        results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out) });
      } catch (e) {
        console.error("assistant tool", b.name, e);
        results.push({ type: "tool_result", tool_use_id: b.id, content: "Error consultando los datos.", is_error: true });
      }
    }
    messages.push({ role: "user", content: results });
    if (round === MAX_TOOL_ROUNDS - 1) reply = textOut || "Listo, revisa lo que preparé.";
  }
  return {
    reply: reply || (ctx.lines.length || ctx.expense ? "Revisa el borrador y confírmalo." : "No te entendí bien. ¿Me lo dices de otra forma?"),
    lines: ctx.lines.length ? ctx.lines : undefined,
    expense: ctx.expense,
    tools: called,
    usage,
  };
}

