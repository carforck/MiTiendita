"use server";
import Anthropic from "@anthropic-ai/sdk";
import { requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import {
  AI_DAILY_LIMIT, aiEnabled, aiUsedToday, answerQuery, askAI, logCommand, OUTCOMES, setOutcome, takeAsk, takeLog,
  type AssistantContext, type AssistantReply, type HistoryTurn, type Outcome,
} from "@/server/assistant";
import { MAX_TEXT, parseQuery } from "@/domain/assistant/interpret";
import { normalize } from "@/domain/assistant/text";

const ctxOf = (c: unknown): AssistantContext => (c === "pos" ? "pos" : "inicio");
const cleanText = (t: unknown) => {
  const s = typeof t === "string" ? t.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "";
  if (!s) throw new BizError("invalid", "Escribe lo que necesitas.");
  return s;
};

const OFF_REPLY =
  "La IA no está activada en esta tienda, así que eso no lo entiendo todavía. Prueba con «2 leches y un pan», «quita el pan», «cóbrale con 20 mil», «a nombre de Luz» o «¿cuánto vendí hoy?».";

/**
 * Lo que las reglas del navegador no resolvieron: primero consultas conocidas (ventas, agotados, fiado)
 * sin IA; si no, Claude con herramientas de solo lectura. Nada aquí cobra, fía ni guarda movimientos.
 */
export async function askAssistantAction(input: { text: string; context: AssistantContext; history?: HistoryTurn[] }) {
  return run(async (): Promise<AssistantReply> => {
    const u = await requireAction();
    const text = cleanText(input?.text);
    const context = ctxOf(input?.context);
    takeAsk(u);
    const t0 = Date.now();

    if (/^(?:hola|buenas|buenos dias|buenas tardes|buenas noches|gracias|muchas gracias)\b/.test(normalize(text))) {
      const reply = /gracias/.test(normalize(text)) ? "¡Con gusto! 🙌" : "¡Hola! Dime qué llevas, por ejemplo «2 leches y un pan», o pregúntame «¿cuánto vendí hoy?».";
      const logId = await logCommand(u, { context, text, source: "rules", intent: "greeting", outcome: "applied", latencyMs: Date.now() - t0 });
      return { reply, source: "rules", logId };
    }
    const q = parseQuery(text);
    if (q) {
      const r = await answerQuery(u, q);
      const logId = await logCommand(u, { context, text, source: "rules", intent: r.intent, outcome: "applied", latencyMs: Date.now() - t0 });
      return { reply: r.reply, source: "rules", logId, link: r.link };
    }
    if (!aiEnabled()) {
      const logId = await logCommand(u, { context, text, source: "off", intent: null, outcome: "failed", latencyMs: Date.now() - t0 });
      return { reply: OFF_REPLY, source: "off", logId };
    }
    if ((await aiUsedToday()) >= AI_DAILY_LIMIT) {
      const logId = await logCommand(u, { context, text, source: "limit", intent: null, outcome: "failed" });
      return { reply: `Por hoy se acabaron las consultas con IA de la tienda (${AI_DAILY_LIMIT} al día). Los comandos sencillos siguen funcionando.`, source: "limit", logId };
    }
    const history = Array.isArray(input?.history)
      ? input.history.filter((h): h is HistoryTurn => !!h && (h.role === "user" || h.role === "assistant") && typeof h.text === "string")
      : [];
    try {
      const r = await askAI(u, text, context, history);
      const pending = !!(r.lines?.length || r.expense);
      const logId = await logCommand(u, {
        context, text, source: "ai", intent: pending ? (r.lines?.length ? "ai:lines" : "ai:expense") : "ai:answer", outcome: pending ? "pending" : "applied",
        tools: r.tools, inputTokens: r.usage.input, outputTokens: r.usage.output, cacheReadTokens: r.usage.cacheRead, latencyMs: Date.now() - t0,
      });
      return { reply: r.reply, source: "ai", logId, lines: r.lines, expense: r.expense };
    } catch (e) {
      // Errores de la API: no se muestra el detalle (podría traer datos de la cuenta)
      const why = e instanceof Anthropic.RateLimitError ? "ai_rate" : e instanceof Anthropic.AuthenticationError ? "ai_auth" : e instanceof Anthropic.APIError ? `ai_${e.status ?? "err"}` : "ai_error";
      console.error("assistant ai", why);
      await logCommand(u, { context, text, source: "ai", intent: why, outcome: "failed", latencyMs: Date.now() - t0 });
      throw new BizError("ai_unavailable", "La IA no respondió ahora. Intenta de nuevo en un momento o usa los comandos sencillos.");
    }
  });
}

/** Registra un comando que las reglas resolvieron en el navegador (métricas del piloto). */
export async function logAssistantAction(input: { text: string; context: AssistantContext; intent: string; outcome: Outcome | "pending" }) {
  return run(async () => {
    const u = await requireAction();
    const text = cleanText(input?.text);
    takeLog(u);
    const outcome = input?.outcome === "pending" || OUTCOMES.includes(input?.outcome as Outcome) ? input.outcome : "applied";
    const intent = typeof input?.intent === "string" ? input.intent.replace(/[^a-z_:,-]/gi, "").slice(0, 60) : null;
    return logCommand(u, { context: ctxOf(input?.context), text, source: "rules", intent, outcome });
  });
}

/** El usuario confirmó, corrigió (deshizo / eligió otra cosa) o canceló lo que propuso el Ayudante. */
export async function assistantOutcomeAction(id: number, outcome: Outcome) {
  return run(async () => {
    const u = await requireAction();
    if (!Number.isInteger(id) || id <= 0 || !OUTCOMES.includes(outcome)) throw new BizError("invalid", "Dato no válido.");
    takeLog(u);
    await setOutcome(u, id, outcome);
  });
}
