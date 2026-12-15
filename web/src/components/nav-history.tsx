"use client";
/**
 * Navegación atrás/adelante para toda la app:
 * - Móvil: barra superior estilo iOS ("‹ Ventas" · título · "›").
 * - Escritorio/tablet: flechas ‹ › junto al logo de la barra lateral.
 * - Gestos táctiles: deslizar → vuelve, deslizar ← avanza (con indicador que dice a dónde va).
 * - Guía la primera vez que se usa, para que el gesto no sea un secreto.
 *
 * Usa la Navigation API (Chrome, Edge, Safari 26+) para saber si hay página anterior/siguiente y cuál es;
 * sin ella, cae a history.length. Si no hay historial (se abrió un enlace directo a /ventas/12),
 * "atrás" lleva a la sección padre (/ventas).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Hand, X } from "lucide-react";

/* ───────────── Nombres de las pantallas ───────────── */

const LABELS: Record<string, string> = {
  "/": "Resumen", "/pos": "Vender", "/caja": "Caja", "/ventas": "Ventas", "/clientes": "Clientes", "/gastos": "Gastos", "/perfil": "Mi perfil",
  "/productos": "Productos", "/productos/nuevo": "Nuevo producto", "/productos/categorias": "Categorías",
  "/compras": "Compras", "/compras/nueva": "Nueva compra", "/compras/proveedores": "Proveedores",
  "/inventario": "Kardex", "/auditoria": "Auditoría", "/usuarios": "Usuarios", "/metodos-pago": "Métodos de pago",
};
const DETAIL: [RegExp, (id: string) => string][] = [
  [/^\/ventas\/(\d+)$/, (id) => `Venta #${id}`],
  [/^\/compras\/(\d+)$/, (id) => `Compra #${id}`],
  [/^\/productos\/(\d+)$/, () => "Producto"],
  [/^\/clientes\/(\d+)$/, () => "Cliente"],
];

export function routeLabel(path: string | null | undefined): string | null {
  if (!path) return null;
  const p = path.length > 1 ? path.replace(/\/$/, "") : path;
  if (LABELS[p]) return LABELS[p];
  for (const [re, f] of DETAIL) { const m = re.exec(p); if (m) return f(m[1]); }
  return null;
}
/** /ventas/12 → /ventas; las secciones de primer nivel no tienen padre. */
function parentOf(path: string): string | null {
  const parts = path.split("/").filter(Boolean);
  return parts.length >= 2 ? `/${parts.slice(0, -1).join("/")}` : null;
}

/* ───────────── Estado del historial ───────────── */

type NavEntry = { url: string | null };
type NavigationApi = {
  canGoBack: boolean; canGoForward: boolean; currentEntry: { index: number } | null; entries(): NavEntry[];
  addEventListener(t: string, f: () => void): void; removeEventListener(t: string, f: () => void): void;
};
const navApi = () => (typeof window === "undefined" ? undefined : (window as unknown as { navigation?: NavigationApi }).navigation);

function pathOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try { const u = new URL(url); return u.origin === location.origin ? u.pathname : null; } catch { return null; }
}

function subscribe(cb: () => void) {
  const n = navApi();
  // El router de Next cambia el historial dentro de un useInsertionEffect: avisar después, no en medio
  const later = () => queueMicrotask(cb);
  n?.addEventListener("currententrychange", later);
  window.addEventListener("popstate", later);
  return () => { n?.removeEventListener("currententrychange", later); window.removeEventListener("popstate", later); };
}
// Instantánea como texto: useSyncExternalStore necesita un valor estable entre lecturas
function snapshot(): string {
  const n = navApi();
  if (!n?.currentEntry) return JSON.stringify([history.length > 1, true, null, null]);
  const i = n.currentEntry.index, list = n.entries();
  return JSON.stringify([n.canGoBack, n.canGoForward, pathOf(list[i - 1]?.url), pathOf(list[i + 1]?.url)]);
}

export type HistoryNav = {
  canBack: boolean; canForward: boolean; backLabel: string | null; forwardLabel: string | null; current: string | null;
  back: () => void; forward: () => void;
};

export function useHistoryNav(): HistoryNav {
  const path = usePathname();
  const router = useRouter();
  const snap = useSyncExternalStore(subscribe, snapshot, () => "[false,false,null,null]");
  const [hasBack, hasFwd, backPath, fwdPath] = JSON.parse(snap) as [boolean, boolean, string | null, string | null];
  const parent = parentOf(path);
  const canBack = hasBack || !!parent;
  return {
    canBack,
    canForward: hasFwd,
    backLabel: hasBack ? routeLabel(backPath) ?? "Atrás" : parent ? routeLabel(parent) : null,
    forwardLabel: hasFwd ? routeLabel(fwdPath) ?? "Adelante" : null,
    current: routeLabel(path),
    back: () => { if (hasBack) history.back(); else if (parent) router.push(parent); },
    forward: () => { if (hasFwd) history.forward(); },
  };
}

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const noop = () => () => {};
const useIsMac = () => useSyncExternalStore(noop, isMac, () => false);

/* ───────────── Escritorio: flechas junto al logo ───────────── */

export function HistoryButtons({ nav }: { nav: HistoryNav }) {
  const mac = useIsMac();
  const kb = (d: "back" | "fwd") => (mac ? (d === "back" ? "⌘[" : "⌘]") : d === "back" ? "Alt+←" : "Alt+→");
  const cls = "grid size-7 place-items-center rounded-full text-ink-2 transition hover:bg-black/[0.06] hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Historial">
      <button type="button" onClick={nav.back} disabled={!nav.canBack} className={cls}
        title={nav.canBack ? `Atrás: ${nav.backLabel ?? "página anterior"} (${kb("back")})` : "No hay página anterior"}
        aria-label={nav.canBack ? `Atrás, a ${nav.backLabel ?? "la página anterior"}` : "Atrás (no disponible)"}>
        <ChevronLeft className="size-[18px]" strokeWidth={2.2} />
      </button>
      <button type="button" onClick={nav.forward} disabled={!nav.canForward} className={cls}
        title={nav.canForward ? `Adelante: ${nav.forwardLabel ?? "página siguiente"} (${kb("fwd")})` : "No hay página siguiente"}
        aria-label={nav.canForward ? `Adelante, a ${nav.forwardLabel ?? "la página siguiente"}` : "Adelante (no disponible)"}>
        <ChevronRight className="size-[18px]" strokeWidth={2.2} />
      </button>
    </div>
  );
}

/* ───────────── Móvil: barra superior estilo iOS ───────────── */

export function MobileTopBar({ nav, right }: { nav: HistoryNav; right?: React.ReactNode }) {
  return (
    <header className="no-print fixed inset-x-0 top-0 z-30 border-b border-line bg-glass pt-[env(safe-area-inset-top)] backdrop-blur-xl md:hidden">
      <div className="relative flex h-12 items-center gap-1 px-1.5">
        <button type="button" onClick={nav.back} disabled={!nav.canBack}
          aria-label={nav.canBack ? `Atrás, a ${nav.backLabel ?? "la página anterior"}` : "Atrás (no disponible)"}
          className="z-10 flex h-10 max-w-[38%] items-center rounded-xl pr-2 text-[15px] text-accent active:bg-accent-soft disabled:text-ink-3">
          <ChevronLeft className="size-6 shrink-0" strokeWidth={2.2} />
          {nav.canBack && <span className="truncate">{nav.backLabel}</span>}
        </button>
        <div className="pointer-events-none absolute inset-x-[30%] truncate text-center text-[15px] font-semibold">{nav.current ?? "MiTiendita"}</div>
        <div className="z-10 ml-auto flex items-center gap-1">
          {right}
          <button type="button" onClick={nav.forward} disabled={!nav.canForward}
            aria-label={nav.canForward ? `Adelante, a ${nav.forwardLabel ?? "la página siguiente"}` : "Adelante (no disponible)"}
            className="grid size-10 place-items-center rounded-xl text-accent active:bg-accent-soft disabled:text-ink-3">
            <ChevronRight className="size-6" strokeWidth={2.2} />
          </button>
        </div>
      </div>
    </header>
  );
}

/* ───────────── Gestos táctiles ───────────── */

const THRESHOLD = 90; // px que hay que deslizar para que cuente
const EDGE = 18; // los bordes son del sistema (atrás de iOS/Android): no competir con ellos

function blocked(target: EventTarget | null): boolean {
  // Con una ventana o una hoja abierta, deslizar no debe sacar al usuario de la pantalla
  if (document.querySelector("[aria-modal], [data-no-swipe]")) return true;
  let el = target instanceof Element ? target : null;
  if (el?.closest("input, textarea, select, [contenteditable=true], video, canvas")) return true;
  // Elementos con desplazamiento horizontal propio (categorías, tablas anchas) se quedan su gesto
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1) {
      const ox = getComputedStyle(el).overflowX;
      if (ox === "auto" || ox === "scroll") return true;
    }
  }
  return false;
}

export function SwipeNav({ nav }: { nav: HistoryNav }) {
  const [drag, setDrag] = useState<{ dir: "back" | "fwd"; progress: number } | null>(null);
  const navRef = useRef(nav);
  useEffect(() => { navRef.current = nav; });

  useEffect(() => {
    let sx = 0, sy = 0, tracking = false, axis: "h" | "v" | null = null, ready = false, dir: "back" | "fwd" = "back";
    const reset = () => { tracking = false; axis = null; ready = false; setDrag(null); };
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return reset();
      const t = e.touches[0];
      if (t.clientX < EDGE || t.clientX > window.innerWidth - EDGE || blocked(e.target)) return;
      sx = t.clientX; sy = t.clientY; tracking = true; axis = null; ready = false;
    };
    const move = (e: TouchEvent) => {
      if (!tracking) return;
      const t = e.touches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (!axis) {
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
        axis = Math.abs(dx) > Math.abs(dy) * 1.6 ? "h" : "v";
        if (axis === "v") { tracking = false; return; }
      }
      dir = dx > 0 ? "back" : "fwd";
      const n = navRef.current;
      if ((dir === "back" && !n.canBack) || (dir === "fwd" && !n.canForward)) { ready = false; setDrag(null); return; }
      const progress = Math.min(1, Math.abs(dx) / THRESHOLD);
      if (progress >= 1 && !ready) navigator.vibrate?.(8);
      ready = progress >= 1;
      setDrag({ dir, progress });
    };
    const end = () => {
      if (tracking && ready) { const n = navRef.current; if (dir === "back") n.back(); else n.forward(); }
      reset();
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
    window.addEventListener("touchcancel", reset);
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", reset);
    };
  }, []);

  if (!drag) return null;
  const done = drag.progress >= 1;
  const label = drag.dir === "back" ? nav.backLabel : nav.forwardLabel;
  const Icon = drag.dir === "back" ? ChevronLeft : ChevronRight;
  return (
    <div aria-live="polite" className={clsx("no-print pointer-events-none fixed top-1/2 z-[60] flex -translate-y-1/2 items-center gap-2", drag.dir === "back" ? "left-2 flex-row" : "right-2 flex-row-reverse")}
      style={{ transform: `translate(${(drag.dir === "back" ? -1 : 1) * (1 - drag.progress) * 40}px, -50%)`, opacity: 0.35 + drag.progress * 0.65 }}>
      <div className={clsx("grid size-11 place-items-center rounded-full shadow-lg transition-colors", done ? "bg-accent text-white" : "bg-surface text-ink-2 ring-1 ring-line")}>
        <Icon className="size-6" strokeWidth={2.4} />
      </div>
      {done && <span className="rounded-full bg-ink/85 px-3 py-1.5 text-[13px] font-medium text-white shadow-lg">Suelta para {drag.dir === "back" ? "volver a" : "ir a"} {label ?? (drag.dir === "back" ? "la página anterior" : "la siguiente")}</span>}
    </div>
  );
}

/* ───────────── Guía de la primera vez ───────────── */

const TIP_KEY = "mt-nav-tip-v1";

export function NavCoach() {
  const [show, setShow] = useState<"touch" | "desktop" | null>(null);
  const mac = useIsMac();
  useEffect(() => {
    if (localStorage.getItem(TIP_KEY)) return;
    const t = setTimeout(() => setShow(window.matchMedia("(pointer: coarse)").matches ? "touch" : "desktop"), 900);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  const close = () => { localStorage.setItem(TIP_KEY, "1"); setShow(null); };
  return (
    <div role="status" className="no-print fixed inset-x-3 bottom-24 z-40 mx-auto max-w-sm rounded-2xl bg-ink/95 p-4 text-white shadow-2xl backdrop-blur md:bottom-6 md:left-[calc(var(--sb-w)+1.5rem)] md:right-auto md:mx-0">
      <button type="button" onClick={close} className="absolute right-2.5 top-2.5 rounded-full p-1 text-white/60 hover:text-white" aria-label="Cerrar guía"><X className="size-4" /></button>
      <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold"><Hand className="size-4" /> Moverte por la app</div>
      {show === "touch" ? (
        <ul className="space-y-1 text-[13px] leading-snug text-white/85">
          <li><b className="text-white">Desliza →</b> en la pantalla para volver atrás.</li>
          <li><b className="text-white">Desliza ←</b> para ir adelante.</li>
          <li>Arriba tienes <b className="text-white">‹ atrás</b> y <b className="text-white">adelante ›</b>; al deslizar te mostramos a dónde vas.</li>
        </ul>
      ) : (
        <ul className="space-y-1 text-[13px] leading-snug text-white/85">
          <li>Usa <b className="text-white">‹ ›</b> junto al logo para ir atrás y adelante (al pasar el mouse ves a dónde).</li>
          <li>Atajos: <kbd className="rounded bg-white/15 px-1">{mac ? "⌘[" : "Alt+←"}</kbd> atrás · <kbd className="rounded bg-white/15 px-1">{mac ? "⌘]" : "Alt+→"}</kbd> adelante. En el trackpad, desliza con dos dedos.</li>
        </ul>
      )}
      <button type="button" onClick={close} className="mt-3 h-9 w-full rounded-xl bg-white text-sm font-semibold text-ink">Entendido</button>
    </div>
  );
}
