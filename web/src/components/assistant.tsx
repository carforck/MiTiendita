"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import clsx from "clsx";
import { ArrowUp, Check, Mic, Sparkles, Undo2, X } from "lucide-react";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { EXPENSE_CATEGORIES, type ExpenseCategory } from "@/domain/expenses";
import { interpret, type Step } from "@/domain/assistant/interpret";
import type { CatalogItem, Person } from "@/domain/assistant/match";
import { askAssistantAction, assistantOutcomeAction, logAssistantAction } from "@/app/(app)/assistant-actions";
import { createExpenseAction } from "@/app/(app)/gastos/actions";
import { toast } from "@/components/toast";

type Ctx = "pos" | "inicio";
type Outcome = "applied" | "confirmed" | "corrected" | "cancelled";
type DraftLine = { productId: number; name: string; qty: number; price: number };
type ExpenseDraft = { amount: number | null; description: string; category: ExpenseCategory };

/** Lo que el Ayudante puede hacer sobre el carrito de Vender (lo pone pos.tsx). Nada de esto escribe en la BD. */
export type CartApi = {
  products: CatalogItem[];
  customers: Person[];
  cart: { productId: number; quantity: number }[];
  /** Agrega; devuelve un error para mostrar (sin stock…) o null. */
  add: (productId: number, qty: number) => string | null;
  remove: (productId: number, qty: number | null) => void;
  clear: () => void;
  setCustomer: (id: number) => void;
  snapshot: () => unknown;
  restore: (s: unknown) => void;
  /** Abre la ventana de cobro de siempre con el efectivo prellenado. Devuelve un error o null. */
  pay: (cash: number | "exact" | null, logId: Promise<number | null>) => string | null;
};

type Choice = { key: string; label: string; sub?: string; run: () => void };
type Turn = {
  id: number;
  who: "me" | "bot";
  text: string;
  tone?: "ok" | "warn" | "info";
  log?: Promise<number | null>;
  undo?: unknown;
  choices?: Choice[];
  draft?: DraftLine[];
  expense?: ExpenseDraft;
  link?: { href: string; label: string };
  settled?: string; // la elección ya se hizo: se muestra en vez de los botones
};

/** Historial de la sesión por pantalla (sobrevive a cerrar y abrir el panel; se borra al recargar). */
const memory: Record<Ctx, Turn[]> = { pos: [], inicio: [] };
let seq = 1;

const SUGGEST: Record<Ctx, string[]> = {
  pos: ["2 leches y un pan", "Quita el pan", "Cóbrale con 20 mil", "Cobra exacto", "A nombre de Luz Dary", "¿Qué se está agotando?"],
  inicio: ["¿Cuánto vendí hoy?", "¿Cuánto vendí esta semana?", "¿Qué se está agotando?", "¿Quién me debe?", "Gasto de 15 mil en bolsas"],
};

const mark = (log: Promise<number | null> | undefined, outcome: Outcome) => {
  void log?.then((id) => { if (id) void assistantOutcomeAction(id, outcome); });
};
const logLocal = (text: string, context: Ctx, intent: string, outcome: Outcome | "pending") =>
  logAssistantAction({ text, context, intent, outcome }).then((r) => (r.ok ? r.data : null)).catch(() => null);

/** Botón "Ayudante" + panel. En Vender recibe `api` para manejar el carrito; en el Inicio solo responde. */
export function AssistantButton({ context, api, canExpense, cashOpen, className, variant = "pill" }: {
  context: Ctx; api?: CartApi; canExpense: boolean; cashOpen?: boolean; className?: string;
  /** "bar": campo grande tipo buscador (Inicio); "pill": botón compacto (Vender). */
  variant?: "pill" | "bar";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "bar" ? (
        <button type="button" onClick={() => setOpen(true)} aria-label="Abrir el Ayudante"
          className={clsx("flex h-12 w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 text-left shadow-card transition hover:border-accent", className)}>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><Sparkles className="size-4" /></span>
          <span className="min-w-0 flex-1 truncate text-[15px] text-ink-3">Pregúntale a tu tienda: «¿cuánto vendí hoy?»</span>
          <Mic className="size-4 shrink-0 text-ink-3" />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen(true)} title="Ayudante: escribe o dicta lo que necesitas"
          className={clsx("flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-accent/30 bg-accent-soft px-3 text-[13px] font-medium text-accent transition hover:bg-accent hover:text-white", className ?? "h-10")}>
          <Sparkles className="size-4" /> Ayudante
        </button>
      )}
      {open && <AssistantPanel context={context} api={api} canExpense={canExpense} cashOpen={cashOpen} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Alto y posición del área visible: con el teclado del celular abierto el panel se encoge y el campo sigue a la vista. */
function useVisualViewport() {
  const [box, setBox] = useState<{ h: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const f = () => setBox({ h: vv.height, top: vv.offsetTop });
    f();
    vv.addEventListener("resize", f);
    vv.addEventListener("scroll", f);
    return () => { vv.removeEventListener("resize", f); vv.removeEventListener("scroll", f); };
  }, []);
  return box;
}

export function AssistantPanel({ context, api, canExpense, cashOpen, onClose }: {
  context: Ctx; api?: CartApi; canExpense: boolean; cashOpen?: boolean; onClose: () => void;
}) {
  const [turns, setTurnsState] = useState<Turn[]>(() => memory[context]);
  const [text, setText] = useState("");
  const [busy, startAsk] = useTransition();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const vv = useVisualViewport();

  const setTurns = (f: (t: Turn[]) => Turn[]) => setTurnsState((prev) => { const next = f(prev).slice(-60); memory[context] = next; return next; });
  const push = (...t: Omit<Turn, "id">[]) => setTurns((x) => [...x, ...t.map((y) => ({ ...y, id: seq++ }))]);
  const patch = (id: number, p: Partial<Turn>) => setTurns((x) => x.map((t) => (t.id === id ? { ...t, ...p } : t)));

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }); }, [turns.length, busy]);

  /* ───── Ejecutar lo que entendieron las reglas ───── */
  const runSteps = (said: string, steps: Step[]) => {
    const kinds = [...new Set(steps.map((s) => s.kind))].join(",");
    const pending = steps.some((s) => ["choose", "confirm_add", "choose_customer", "expense"].includes(s.kind));
    const log = logLocal(said, context, kinds, pending ? "pending" : "applied");
    const out: Omit<Turn, "id">[] = [];
    if (!api && steps.some((s) => ["add", "confirm_add", "choose", "remove", "remove_missing", "clear", "customer", "choose_customer", "pay", "not_found", "customer_missing"].includes(s.kind))) {
      out.push({ who: "bot", text: "Eso se hace en Vender: ábrelo y dímelo allí.", tone: "info", link: { href: "/pos", label: "Ir a Vender" }, log });
    }
    const before = api?.snapshot();
    const added: string[] = [], warns: string[] = [];
    let pay: Extract<Step, { kind: "pay" }> | null = null;
    for (const s of steps) {
      if (s.kind === "expense") {
        if (!canExpense) warns.push("No tienes permiso para registrar gastos.");
        else out.push({ who: "bot", text: "Revisa el gasto y regístralo:", expense: { amount: s.amount, description: s.description, category: s.category }, log });
        continue;
      }
      if (!api) continue;
      switch (s.kind) {
        case "add": {
          const err = api.add(s.productId, s.qty);
          if (err) warns.push(err); else added.push(`${s.qty} × ${s.name}`);
          break;
        }
        case "confirm_add":
          out.push({ who: "bot", text: `¿Seguro que son ${s.qty} × ${s.name}? Es bastante.`, tone: "warn", log,
            choices: [{ key: "y", label: `Sí, agregar ${s.qty}`, sub: formatMoney(s.qty * s.price), run: () => { const e = api.add(s.productId, s.qty); if (e) toast.warn(e); } }] });
          break;
        case "choose":
          out.push({ who: "bot", text: `¿Cuál «${s.query}»?${s.qty > 1 ? ` (${s.qty} und.)` : ""}`, log,
            choices: s.options.map((o) => ({ key: String(o.id), label: o.name, sub: formatMoney(o.price), run: () => { const e = api.add(o.id, s.qty); if (e) toast.warn(e); } })) });
          break;
        case "not_found": warns.push(`No encontré «${s.query}». Si así lo piden, ponle ese alias al producto en Productos.`); break;
        case "remove": api.remove(s.productId, s.qty); added.push(s.qty ? `quité ${s.qty} × ${s.name}` : `quité ${s.name}`); break;
        case "remove_missing": warns.push(`«${s.query}» no está en la venta.`); break;
        case "clear": api.clear(); added.push("vacié la venta"); break;
        case "customer": api.setCustomer(s.customerId); added.push(`cliente: ${s.name}`); if (s.credit) warns.push("Para fiar, toca Cobrar y elige «Fiado»: ahí se revisa el cupo."); break;
        case "choose_customer":
          out.push({ who: "bot", text: `¿Cuál cliente «${s.query}»?`, log, choices: s.options.map((o) => ({ key: String(o.id), label: o.name, run: () => api.setCustomer(o.id) })) });
          break;
        case "customer_missing": warns.push(`No encontré al cliente «${s.query}». Créalo con el botón + junto al cliente.`); break;
        case "pay": pay = s; break;
      }
    }
    if (added.length) out.unshift({ who: "bot", text: `Listo: ${added.join(", ")}.`, tone: "ok", undo: before, log });
    if (warns.length) out.push({ who: "bot", text: warns.join(" "), tone: "warn" });
    if (pay && api) {
      const p = pay;
      // Se espera a que React aplique lo agregado para que el total del cobro ya lo incluya
      setTimeout(() => {
        const err = api.pay(p.cash, log);
        if (err) push({ who: "bot", text: err, tone: "warn" });
        else {
          push({ who: "bot", text: p.cash === "exact" ? "Abrí el cobro con el valor exacto. Confírmalo ahí." : p.cash ? `Abrí el cobro con ${formatMoney(p.cash)} en efectivo. Revisa y confirma.` : "Abrí el cobro. Elige cómo paga y confirma.", tone: "ok" });
          onClose();
        }
      }, 0);
    }
    if (!out.length && !pay) out.push({ who: "bot", text: "No te entendí. ¿Me lo dices de otra forma?", tone: "warn" });
    push(...out);
  };

  /* ───── Preguntar al servidor (consultas o IA) ───── */
  const ask = (said: string) => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      push({ who: "bot", text: "Sin internet solo entiendo comandos sencillos como «2 panes» o «cóbrale con 20 mil».", tone: "warn" });
      return;
    }
    const history = turns.filter((t) => t.text).slice(-6).map((t) => ({ role: t.who === "me" ? "user" as const : "assistant" as const, text: t.text }));
    startAsk(async () => {
      try {
        const r = await askAssistantAction({ text: said, context, history });
        if (!r.ok) { push({ who: "bot", text: r.message, tone: "warn" }); return; }
        const d = r.data;
        const log = Promise.resolve(d.logId);
        push({ who: "bot", text: d.reply, tone: d.source === "off" || d.source === "limit" ? "info" : undefined, link: d.link, log,
          draft: api && d.lines?.length ? d.lines : undefined,
          expense: canExpense && d.expense ? d.expense : undefined });
      } catch {
        push({ who: "bot", text: "No se pudo consultar. Revisa la conexión e intenta de nuevo.", tone: "warn" });
      }
    });
  };

  const send = (raw?: string) => {
    const said = (raw ?? text).replace(/\s+/g, " ").trim();
    if (!said || busy) return;
    setText("");
    push({ who: "me", text: said });
    const steps = interpret(said, { products: api?.products ?? [], customers: api?.customers ?? [], cart: api?.cart ?? [] });
    if (steps.length === 1 && steps[0].kind === "ask") ask(said);
    else runSteps(said, steps.filter((s) => s.kind !== "ask"));
  };

  const pick = (t: Turn, c: Choice) => { c.run(); patch(t.id, { settled: c.label, choices: undefined }); mark(t.log, "confirmed"); };
  const undo = (t: Turn) => { api?.restore(t.undo); patch(t.id, { undo: undefined, settled: "Deshecho" }); mark(t.log, "corrected"); };
  const addDraft = (t: Turn) => {
    if (!api || !t.draft) return;
    const before = api.snapshot();
    const errs = t.draft.map((l) => api.add(l.productId, l.qty)).filter(Boolean);
    patch(t.id, { draft: undefined, settled: errs.length ? `Agregado con avisos: ${errs.join(" ")}` : "Agregado a la venta", undo: before });
    mark(t.log, "confirmed");
  };
  const dropDraft = (t: Turn) => { patch(t.id, { draft: undefined, expense: undefined, settled: "Descartado" }); mark(t.log, "cancelled"); };

  // Solo se deshace lo último: deshacer algo viejo pisaría lo que se hizo después
  const lastUndo = turns.findLast((t) => t.undo !== undefined)?.id;
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-x-0 z-50 flex items-end justify-center text-left sm:items-center sm:p-4" style={vv ? { top: vv.top, height: vv.h } : { top: 0, bottom: 0 }}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-labelledby="ayudante-title"
        className="relative flex max-h-[92%] min-h-[50%] w-full max-w-lg flex-col rounded-t-[24px] bg-surface shadow-2xl sm:h-[640px] sm:max-h-full sm:rounded-[24px]">
        <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 pb-3 pt-3 sm:pt-5">
          <div className="min-w-0">
            <h2 id="ayudante-title" className="flex items-center gap-2 text-lg font-semibold"><Sparkles className="size-5 text-accent" /> Ayudante</h2>
            <p className="text-[13px] text-ink-2">Escribe o dicta con el <Mic className="inline size-3.5 align-[-2px]" /> de tu teclado. Nada se cobra sin tu toque.</p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-full bg-surface-2 p-1.5 text-ink-2 hover:text-ink" aria-label="Cerrar"><X className="size-4" /></button>
        </div>

        <div ref={listRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overflow-x-hidden px-4 py-4" aria-live="polite">
          {turns.length === 0 && (
            <div className="px-2 py-4 text-center text-sm text-ink-2">
              <Sparkles className="mx-auto mb-2 size-8 text-accent/60" />
              {context === "pos" ? "Dime qué lleva el cliente, por ejemplo «dos leches alquería y un pan», y cuando termines «cóbrale con 20 mil»." : "Pregúntame por las ventas, lo que se está agotando o quién te debe."}
            </div>
          )}
          {turns.map((t) => <Bubble key={t.id} t={t} canUndo={t.id === lastUndo} cashOpen={cashOpen} onPick={pick} onUndo={undo} onAdd={addDraft} onDrop={dropDraft} onSaved={(tt) => { patch(tt.id, { expense: undefined, settled: "Gasto registrado (queda pendiente de aprobación)" }); mark(tt.log, "confirmed"); }} />)}
          {busy && <div className="flex w-fit items-center gap-1 rounded-2xl rounded-bl-md bg-surface-2 px-4 py-3" aria-label="Pensando"><Dot /><Dot d="150ms" /><Dot d="300ms" /></div>}
        </div>

        <div className="shrink-0 border-t border-line px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          <div className="no-scrollbar -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1">
            {SUGGEST[context].map((s) => (
              <button key={s} type="button" onClick={() => { setText(s); inputRef.current?.focus(); }}
                className="h-8 shrink-0 whitespace-nowrap rounded-full border border-line bg-surface-2 px-3 text-[13px] text-ink-2 hover:border-accent hover:text-accent">{s}</button>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-center gap-2">
            <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} autoFocus maxLength={300}
              placeholder={context === "pos" ? "Ej.: 3 panes y una coca cola" : "Ej.: ¿cuánto vendí hoy?"} aria-label="Escribe o dicta al Ayudante"
              enterKeyHint="send" autoComplete="off" autoCorrect="on" spellCheck={false}
              className="h-12 min-w-0 flex-1 rounded-2xl border border-line bg-surface-2 px-4 text-[16px] outline-none focus:border-accent focus:ring-4 focus:ring-accent-soft" />
            <button type="submit" disabled={!text.trim() || busy} aria-label="Enviar"
              className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-white transition active:scale-95 disabled:opacity-40"><ArrowUp className="size-5" /></button>
          </form>
        </div>
      </div>
    </div>,
    document.body,
  );
}

const Dot = ({ d = "0ms" }: { d?: string }) => <span className="size-1.5 animate-bounce rounded-full bg-ink-3" style={{ animationDelay: d }} />;

function Bubble({ t, canUndo, cashOpen, onPick, onUndo, onAdd, onDrop, onSaved }: {
  t: Turn; canUndo: boolean; cashOpen?: boolean; onPick: (t: Turn, c: Choice) => void; onUndo: (t: Turn) => void; onAdd: (t: Turn) => void; onDrop: (t: Turn) => void; onSaved: (t: Turn) => void;
}) {
  if (t.who === "me") return <div className="ml-auto w-fit max-w-[85%] break-words rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-[15px] text-white">{t.text}</div>;
  return (
    <div className="w-fit max-w-[92%] space-y-2">
      <div className={clsx("break-words rounded-2xl rounded-bl-md px-3.5 py-2 text-[15px]",
        t.tone === "ok" ? "bg-ok/12 text-ink" : t.tone === "warn" ? "bg-warn/12 text-ink" : t.tone === "info" ? "bg-accent-soft text-ink" : "bg-surface-2 text-ink")}>
        {t.text}
        {t.link && <> <Link href={t.link.href} className="font-medium text-accent underline-offset-2 hover:underline">{t.link.label}</Link></>}
      </div>
      {t.choices && (
        <div className="flex flex-col gap-1.5">
          {t.choices.map((c) => (
            <button key={c.key} type="button" onClick={() => onPick(t, c)}
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3.5 py-2 text-left text-sm hover:border-accent active:scale-[0.99]">
              <span className="min-w-0 truncate font-medium">{c.label}</span>{c.sub && <span className="tabular shrink-0 text-ink-2">{c.sub}</span>}
            </button>
          ))}
        </div>
      )}
      {t.draft && (
        <div className="rounded-xl border border-line bg-surface p-3 text-sm">
          <ul className="space-y-1">
            {t.draft.map((l) => <li key={l.productId} className="flex justify-between gap-3"><span className="min-w-0 truncate">{l.qty} × {l.name}</span><span className="tabular shrink-0">{formatMoney(l.qty * l.price)}</span></li>)}
          </ul>
          <div className="mt-2.5 flex gap-2">
            <button type="button" onClick={() => onAdd(t)} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent font-medium text-white active:scale-[0.98]"><Check className="size-4" /> Agregar a la venta</button>
            <button type="button" onClick={() => onDrop(t)} className="h-10 rounded-xl px-3 text-ink-2 hover:bg-surface-2">Descartar</button>
          </div>
        </div>
      )}
      {t.expense && <ExpenseCard draft={t.expense} cashOpen={cashOpen} onSaved={() => onSaved(t)} onDrop={() => onDrop(t)} />}
      {t.settled && <div className="flex items-center gap-1.5 px-1 text-[13px] text-ink-2"><Check className="size-3.5" /> {t.settled}</div>}
      {canUndo && (
        <button type="button" onClick={() => onUndo(t)} className="flex items-center gap-1 px-1 text-[13px] font-medium text-accent"><Undo2 className="size-3.5" /> Deshacer</button>
      )}
    </div>
  );
}

/** Borrador de gasto: se registra con el flujo de siempre (queda pendiente de aprobación). */
function ExpenseCard({ draft, cashOpen, onSaved, onDrop }: { draft: ExpenseDraft; cashOpen?: boolean; onSaved: () => void; onDrop: () => void }) {
  const [amount, setAmount] = useState(draft.amount ? formatTyping(String(Math.round(draft.amount / 100)), 0) : "");
  const [description, setDescription] = useState(draft.description);
  const [category, setCategory] = useState<ExpenseCategory>(draft.category);
  const [paidFrom, setPaidFrom] = useState<"drawer" | "other">(cashOpen === false ? "other" : "drawer");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = () => start(async () => {
    setError(null);
    const fd = new FormData();
    fd.set("kind", "expense"); fd.set("category", category); fd.set("description", description); fd.set("amount", amount); fd.set("paidFrom", paidFrom);
    const r = await createExpenseAction(fd);
    if (!r.ok) { setError(r.message); return; }
    toast.success("Gasto registrado", { detail: `${formatMoney(toCents(amount) ?? 0)} · queda pendiente de aprobación` });
    onSaved();
  });
  const field = "h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-[16px] outline-none focus:border-accent";
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface p-3 text-sm">
      <label className="block"><span className="text-xs text-ink-2">Monto</span>
        <input inputMode="numeric" value={amount} onChange={(e) => setAmount(formatTyping(e.target.value, 0))} className={clsx(field, "tabular")} placeholder="0" aria-label="Monto del gasto" />
      </label>
      <label className="block"><span className="text-xs text-ink-2">Descripción</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} className={field} placeholder="Ej.: bolsas" aria-label="Descripción del gasto" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block"><span className="text-xs text-ink-2">Categoría</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className={field} aria-label="Categoría">
            {EXPENSE_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
        <label className="block"><span className="text-xs text-ink-2">Sale de</span>
          <select value={paidFrom} onChange={(e) => setPaidFrom(e.target.value as "drawer" | "other")} className={field} aria-label="De dónde sale">
            <option value="drawer">La caja</option>
            <option value="other">Transferencia u otro</option>
          </select>
        </label>
      </div>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={save} disabled={pending || !toCents(amount) || description.trim().length < 3}
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent font-medium text-white active:scale-[0.98] disabled:opacity-40"><Check className="size-4" /> {pending ? "Registrando…" : "Registrar gasto"}</button>
        <button type="button" onClick={onDrop} className="h-10 rounded-xl px-3 text-ink-2 hover:bg-surface-2">Descartar</button>
      </div>
    </div>
  );
}
