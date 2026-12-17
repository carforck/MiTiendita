"use client";
/**
 * Turno del cajero dentro de Vender:
 * - ShiftChip (arriba): qué turno es, cuándo se abrió y por quién, y cuánto lleva.
 * - ShiftStrip (abajo, tablet/PC): balance sutil del turno con el efectivo oculto ($ •••••) hasta tocar el ojo.
 * - La hoja de resumen se abre desde cualquiera de los dos; trae "Cerrar caja" y "Pausar caja".
 * El efectivo del cajón no se muestra por defecto: el cliente ve la pantalla desde el mostrador.
 */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { ChevronRight, Eye, EyeOff, FileText, Lock, Moon, Sun, Sunrise, Tablet, Wallet, X } from "lucide-react";
import { formatMoney, formatTime } from "@/lib/format";
import { shiftSummaryAction } from "@/app/(app)/pos/shift-actions";
import type { ShiftSummary } from "@/server/shift";
import { pauseScreen } from "./lock-screen";
import { setTabletPref, useTabletMode, useTabletPref, type TabletPref } from "./tablet-mode";

/** Avisa a la barra del turno que cambió algo (venta, devolución): se vuelve a consultar. */
export const notifyShift = () => window.dispatchEvent(new Event("mt:shift"));

function useShift() {
  const [s, setS] = useState<ShiftSummary | null | undefined>(undefined);
  const refresh = useCallback(async () => {
    // Sin red o al salir de la página (Safari: "Load failed"): se deja el último dato y se reintenta en el próximo ciclo
    const r = await shiftSummaryAction().catch(() => null);
    if (r?.ok) setS(r.data);
  }, []);
  useEffect(() => {
    const go = () => { void refresh(); };
    go();
    const t = setInterval(go, 60_000);
    window.addEventListener("mt:shift", go);
    window.addEventListener("focus", go);
    return () => { clearInterval(t); window.removeEventListener("mt:shift", go); window.removeEventListener("focus", go); };
  }, [refresh]);
  return s;
}

function useNow(every = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { const tick = () => setNow(Date.now()); tick(); const t = setInterval(tick, every); return () => clearInterval(t); }, [every]);
  return now;
}

const SHIFT_ICON = { mañana: Sunrise, tarde: Sun, noche: Moon } as const;
const elapsed = (from: string, now: number | null) => {
  if (!now) return "";
  const m = Math.max(0, Math.floor((now - new Date(from).getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

export function ShiftBar({ children }: { children?: React.ReactNode }) {
  const s = useShift();
  const [open, setOpen] = useState(false);
  return (
    <>
      <ShiftChip s={s} onOpen={() => setOpen(true)} />
      {children}
      {open && s && <ShiftSheet s={s} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShiftChip({ s, onOpen }: { s: ShiftSummary | null | undefined; onOpen: () => void }) {
  const now = useNow();
  if (s === undefined) return <div className="h-7" aria-hidden />;
  if (!s) return null; // caja cerrada: ya lo dice el aviso naranja de Vender
  const Icon = SHIFT_ICON[s.shift];
  return (
    <span className="flex min-w-0 max-w-full items-center gap-1.5">
      <button type="button" onClick={onOpen} title="Ver el resumen del turno"
        className="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-ok/12 px-2.5 py-1 text-[12px] font-medium text-[#1f7a35] transition hover:bg-ok/20">
        <span className="size-2 shrink-0 animate-pulse rounded-full bg-ok" aria-hidden />
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">Turno {s.shift} · {formatTime(new Date(s.openedAt))} · {s.openedBy.split(" ")[0]}<span className="hidden sm:inline"> · {elapsed(s.openedAt, now)}</span></span>
        <ChevronRight className="size-3.5 shrink-0" aria-hidden />
      </button>
      <button type="button" onClick={pauseScreen} title="Pausar caja: bloquea la pantalla hasta que pongas tu contraseña"
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-black/[0.05] px-2.5 py-1 text-[12px] font-medium text-ink-2 transition hover:bg-black/[0.08] hover:text-ink">
        <Lock className="size-3.5" /> <span className="hidden sm:inline">Pausar</span>
      </button>
    </span>
  );
}

/** Franja inferior (tablet/PC): balance del turno, discreto. */
export function ShiftStrip() {
  const s = useShift();
  const [show, setShow] = useState(false);
  const [open, setOpen] = useState(false);
  if (!s) return null;
  const others = s.byMethod.filter((m) => m.name !== "Efectivo" && m.total > 0);
  return (
    <>
      <div className="hide-on-kb hidden items-center gap-x-4 gap-y-1 border-t border-line bg-surface-2/80 px-6 py-2 text-[12px] text-ink-2 backdrop-blur md:flex md:flex-wrap">
        <span><b className="font-semibold text-ink">{s.count}</b> {s.count === 1 ? "venta" : "ventas"} en el turno · <b className="tabular font-semibold text-ink">{formatMoney(s.total)}</b></span>
        <span className="inline-flex items-center gap-1">
          Efectivo en cajón <b className="tabular font-semibold text-ink">{show ? formatMoney(s.drawer.expected) : "$ •••••"}</b>
          <button type="button" onClick={() => setShow((v) => !v)} className="rounded p-0.5 hover:bg-black/[0.06]" aria-label={show ? "Ocultar efectivo" : "Mostrar efectivo"}>
            {show ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
          </button>
        </span>
        {others.map((m) => <span key={m.name}>{m.name} <b className="tabular font-semibold text-ink">{formatMoney(m.total)}</b></span>)}
        <button type="button" onClick={() => setOpen(true)} className="ml-auto inline-flex items-center gap-0.5 font-medium text-accent">Resumen del turno <ChevronRight className="size-3.5" /></button>
      </div>
      {open && <ShiftSheet s={s} onClose={() => setOpen(false)} />}
    </>
  );
}

function ShiftSheet(props: { s: ShiftSummary; onClose: () => void }) {
  // Se dibuja en <body>: el encabezado de Vender usa backdrop-blur y eso ancla los "fixed" a él
  return createPortal(<ShiftSheetBody {...props} />, document.body);
}

function ShiftSheetBody({ s, onClose }: { s: ShiftSummary; onClose: () => void }) {
  const [show, setShow] = useState(false);
  const now = useNow();
  const d = s.drawer;
  const hide = (v: number) => (show ? formatMoney(v) : "$ •••••");
  const Icon = SHIFT_ICON[s.shift];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-labelledby="shift-title" className="relative max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[24px]">
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-full bg-ok/12 text-[#1f7a35]"><Icon className="size-5" /></span>
          <div>
            <h2 id="shift-title" className="text-lg font-semibold">Turno {s.shift} · #{s.id}</h2>
            <p className="text-sm text-ink-2">Abierto a las {formatTime(new Date(s.openedAt))} por {s.openedBy} · {elapsed(s.openedAt, now)}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-surface-2 p-3"><div className="text-xs text-ink-2">Ventas</div><div className="tabular text-xl font-semibold">{s.count}</div></div>
          <div className="rounded-2xl bg-surface-2 p-3"><div className="text-xs text-ink-2">Vendido</div><div className="tabular text-xl font-semibold">{formatMoney(s.total)}</div></div>
        </div>

        <h3 className="mb-1.5 mt-4 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Por método de pago</h3>
        <ul className="tabular divide-y divide-line rounded-2xl border border-line text-sm">
          {s.byMethod.length === 0 && <li className="px-3 py-2.5 text-ink-2">Aún no hay ventas en este turno.</li>}
          {s.byMethod.map((m) => <li key={m.name} className="flex justify-between px-3 py-2.5"><span>{m.name}</span><b className="font-medium">{m.name === "Efectivo" ? hide(m.total) : formatMoney(m.total)}</b></li>)}
        </ul>

        <div className="mb-1.5 mt-4 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold uppercase tracking-wide text-ink-2">Efectivo del cajón</h3>
          <button type="button" onClick={() => setShow((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium text-accent">
            {show ? <><EyeOff className="size-3.5" /> Ocultar</> : <><Eye className="size-3.5" /> Mostrar</>}
          </button>
        </div>
        <dl className="tabular space-y-1.5 rounded-2xl border border-line p-3 text-sm">
          <Row label="Base de apertura" value={hide(d.opening)} />
          <Row label="+ Ventas en efectivo" value={hide(d.sales)} />
          {d.creditPayments > 0 && <Row label="+ Abonos de fiado" value={hide(d.creditPayments)} />}
          {d.cashIn > 0 && <Row label="+ Entradas" value={hide(d.cashIn)} />}
          {d.refunds > 0 && <Row label="− Devoluciones y anulaciones" value={hide(d.refunds)} />}
          {d.cashOut > 0 && <Row label="− Retiros" value={hide(d.cashOut)} />}
          {d.expenses > 0 && <Row label="− Gastos pagados" value={hide(d.expenses)} />}
          {d.supplierPayments > 0 && <Row label="− Pagos a proveedores" value={hide(d.supplierPayments)} />}
          <div className="flex justify-between border-t border-line pt-1.5 font-semibold"><dt>Debería haber</dt><dd>{hide(d.expected)}</dd></div>
        </dl>
        {s.lastSale && <p className="mt-3 text-xs text-ink-2">Última venta: <Link href={`/ventas/${s.lastSale.id}`} className="text-accent">#{s.lastSale.id}</Link> · {formatMoney(s.lastSale.total)} · {formatTime(new Date(s.lastSale.at))}</p>}

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { onClose(); pauseScreen(); }} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-2 font-medium"><Lock className="size-4" /> Pausar caja</button>
          <Link href="/caja#cerrar" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-ink font-medium text-white"><Wallet className="size-4" /> Cerrar caja</Link>
        </div>
        <Link href={`/caja/turno/${s.id}`} onClick={onClose} className="mt-2 flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium text-accent"><FileText className="size-4" /> Reporte X (corte parcial)</Link>
        <p className={clsx("mt-2 text-center text-xs text-ink-2")}>Al cerrar, cuentas el efectivo y la app te dice si cuadra, sobra o falta.</p>
        <TabletModeOption />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between"><dt className="text-ink-2">{label}</dt><dd>{value}</dd></div>;
}

/** Modo tablet (botones grandes y teclado en pantalla): automático en pantallas táctiles grandes; aquí se puede forzar. */
function TabletModeOption() {
  const pref = useTabletPref();
  const on = useTabletMode();
  const opts: { id: TabletPref; label: string }[] = [{ id: "auto", label: "Automático" }, { id: "on", label: "Siempre" }, { id: "off", label: "Nunca" }];
  return (
    <div className="mt-4 rounded-2xl border border-line p-3">
      <div className="flex items-center gap-2 text-sm font-medium"><Tablet className="size-4 text-ink-2" /> Modo tablet <span className="text-xs font-normal text-ink-2">· {on ? "activo" : "apagado"}</span></div>
      <p className="mt-0.5 text-xs text-ink-2">Botones grandes y teclado numérico en pantalla. En automático se activa en pantallas táctiles grandes.</p>
      <div role="radiogroup" aria-label="Modo tablet" className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
        {opts.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={pref === o.id} onClick={() => setTabletPref(o.id)}
            className={clsx("h-9 rounded-lg text-[13px] font-medium transition", pref === o.id ? "bg-surface text-ink shadow-sm" : "text-ink-2 hover:text-ink")}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
