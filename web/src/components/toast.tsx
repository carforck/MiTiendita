"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";

/**
 * Avisos (toasts) de toda la app: cuentan cómo va cada proceso en lenguaje del negocio.
 *
 *   toast.success("Cliente guardado", { detail: "Ana Pérez" });
 *   toast.error("No se pudo guardar");
 *   const id = toast.loading("Cerrando caja…");  toast.update(id, { tone: "success", message: "Caja cerrada" });
 *   const r = await toast.promise(guardarAction(x), { loading: "Guardando…", success: (data) => "Guardado" });
 *
 * `toast.promise` entiende el `ActionResult` de las server actions ({ ok:false, message } → aviso de error con ese
 * mensaje) y también promesas que fallan. Devuelve el mismo valor que la promesa para seguir el flujo.
 */

export type ToastTone = "success" | "error" | "info" | "warn" | "loading";
export type ToastOpts = { detail?: string; duration?: number; id?: number };
type Item = { id: number; tone: ToastTone; message: string; detail?: string; duration: number; v: number };
export type ToastMsg = string | { message: string; detail?: string; tone?: Exclude<ToastTone, "loading">; duration?: number };

const DURATION: Record<ToastTone, number> = { success: 4000, info: 5000, warn: 7000, error: 9000, loading: 0 };
const MAX = 4;

let items: Item[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => items;
const empty: Item[] = [];

function push(tone: ToastTone, message: string, o: ToastOpts = {}): number {
  const duration = o.duration ?? DURATION[tone];
  if (o.id !== undefined && items.some((t) => t.id === o.id)) {
    items = items.map((t) => (t.id === o.id ? { ...t, tone, message, detail: o.detail, duration, v: t.v + 1 } : t));
  } else {
    // El mismo aviso repetido (p. ej. «Agregado: Arroz» varias veces) reinicia su tiempo en vez de apilarse
    const same = o.id === undefined && tone !== "loading" && items.find((t) => t.tone === tone && t.message === message && t.detail === o.detail);
    if (same) { items = items.map((t) => (t === same ? { ...t, v: t.v + 1 } : t)); emit(); return same.id; }
    const id = o.id ?? ++seq;
    items = [...items, { id, tone, message, detail: o.detail, duration, v: 0 }].slice(-MAX);
    emit();
    return id;
  }
  emit();
  return o.id;
}

type Failed = { ok: false; message: string; code?: string };
const isFailed = (v: unknown): v is Failed => !!v && typeof v === "object" && (v as { ok?: unknown }).ok === false && typeof (v as { message?: unknown }).message === "string";
/** Lo que llega al `success` de toast.promise: el `data` si es un ActionResult, si no el valor tal cual. */
type Data<T> = [Extract<T, { ok: true }>] extends [never] ? T : Extract<T, { ok: true }> extends { data: infer D } ? D : T;

function show(id: number, m: ToastMsg, tone: Exclude<ToastTone, "loading">) {
  if (typeof m === "string") push(tone, m, { id });
  else push(m.tone ?? tone, m.message, { id, detail: m.detail, duration: m.duration });
}

export const toast = {
  success: (message: string, o?: ToastOpts) => push("success", message, o),
  error: (message: string, o?: ToastOpts) => push("error", message, o),
  info: (message: string, o?: ToastOpts) => push("info", message, o),
  warn: (message: string, o?: ToastOpts) => push("warn", message, o),
  /** Aviso que se queda mientras dura el proceso; cámbialo luego con `update` o ciérralo con `dismiss`. */
  loading: (message: string, o?: ToastOpts) => push("loading", message, o),
  update: (id: number, m: { tone?: ToastTone; message: string; detail?: string; duration?: number }) =>
    push(m.tone ?? items.find((t) => t.id === id)?.tone ?? "info", m.message, { id, detail: m.detail, duration: m.duration }),
  dismiss: (id?: number) => { items = id === undefined ? [] : items.filter((t) => t.id !== id); emit(); },
  /** Envuelve un proceso: «Guardando…» mientras corre y luego éxito o error en el mismo aviso. */
  async promise<T>(p: Promise<T>, m: {
    loading: string; loadingDetail?: string;
    success: ToastMsg | ((data: Data<T>) => ToastMsg | null);
    error?: ToastMsg | ((message: string) => ToastMsg | null);
  }): Promise<T> {
    // Un nuevo intento deja atrás los errores anteriores
    if (items.some((t) => t.tone === "error")) items = items.filter((t) => t.tone !== "error");
    const id = push("loading", m.loading, { detail: m.loadingDetail });
    const fail = (message: string) => {
      const e = typeof m.error === "function" ? m.error(message) : m.error ?? message;
      if (e === null) toast.dismiss(id); else show(id, e, "error");
    };
    try {
      const v = await p;
      if (isFailed(v)) { fail(v.message); return v; }
      const data = (v && typeof v === "object" && (v as { ok?: unknown }).ok === true && "data" in v ? (v as { data: unknown }).data : v) as Data<T>;
      const s = typeof m.success === "function" ? m.success(data) : m.success;
      if (s === null) toast.dismiss(id); else show(id, s, "success");
      return v;
    } catch (e) {
      fail(navigator.onLine === false ? "Sin conexión a internet. Revisa la red e intenta de nuevo." : "No se pudo completar. Revisa la conexión e intenta de nuevo.");
      throw e;
    }
  },
};

const ICON = { success: CheckCircle2, error: XCircle, info: Info, warn: AlertTriangle, loading: Loader2 };
const COLOR = { success: "text-ok", error: "text-danger", info: "text-accent", warn: "text-warn", loading: "text-accent" };

/**
 * Se monta una vez por layout. Móvil: arriba, bajo la barra superior (no tapa pestañas ni el carrito flotante).
 * Tablet/escritorio: esquina superior derecha. Va encima de las hojas y diálogos.
 */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot, () => empty);
  const polite = list.filter((t) => t.tone !== "error");
  const urgent = list.filter((t) => t.tone === "error");
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 top-[calc(var(--app-top)+0.5rem)] z-[70] flex flex-col items-center gap-2 px-3 md:inset-x-auto md:right-4 md:top-4 md:w-[380px] md:items-stretch md:px-0">
      {/* Regiones vivas siempre montadas para que el lector de pantalla anuncie cada cambio */}
      <div role="status" aria-live="polite" className={REGION}>{polite.map((t) => <ToastCard key={t.id} t={t} />)}</div>
      <div role="alert" aria-live="assertive" className={REGION}>{urgent.map((t) => <ToastCard key={t.id} t={t} />)}</div>
    </div>
  );
}

const REGION = "flex w-full flex-col items-center gap-2 empty:hidden md:items-stretch";

function ToastCard({ t }: { t: Item }) {
  const Icon = ICON[t.tone];
  const hover = useRef(false);
  // Se cierra solo (los errores duran más); al pasar el mouse o enfocar se queda quieto
  useEffect(() => {
    if (!t.duration) return;
    let left = t.duration;
    let last = Date.now();
    const iv = setInterval(() => {
      const now = Date.now();
      if (!hover.current && !document.hidden) left -= now - last;
      last = now;
      if (left <= 0) toast.dismiss(t.id);
    }, 250);
    return () => clearInterval(iv);
  }, [t.id, t.v, t.duration]);
  return (
    <div
      onMouseEnter={() => (hover.current = true)} onMouseLeave={() => (hover.current = false)}
      onFocus={() => (hover.current = true)} onBlur={() => (hover.current = false)}
      data-tone={t.tone}
      className="toast-in pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-line bg-surface/95 py-3 pl-3.5 pr-2 text-ink shadow-[0_8px_30px_rgb(0_0_0/0.12)] backdrop-blur-xl md:max-w-none"
    >
      <Icon aria-hidden className={clsx("mt-px size-5 shrink-0", COLOR[t.tone], t.tone === "loading" && "animate-spin")} />
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium leading-5">{t.message}</p>
        {t.detail && <p className="tabular mt-0.5 text-[13px] leading-5 text-ink-2">{t.detail}</p>}
      </div>
      {t.tone !== "loading" && (
        <button type="button" onClick={() => toast.dismiss(t.id)} aria-label="Cerrar aviso" className="-my-1 grid size-8 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-line/50 hover:text-ink">
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
