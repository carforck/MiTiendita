"use client";
import { useSyncExternalStore } from "react";
import clsx from "clsx";
import { CalendarDays, Clock as ClockIcon } from "lucide-react";

const TZ = "America/Bogota";
const dateFmt = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
const shortDateFmt = new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true, timeZone: TZ });

// Un solo temporizador compartido por todos los relojes de la página
let now = 0;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
function subscribe(cb: () => void) {
  listeners.add(cb);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => { now = Date.now(); listeners.forEach((l) => l()); }, 1000);
  }
  return () => {
    listeners.delete(cb);
    if (!listeners.size) { clearInterval(timer); timer = undefined; }
  };
}
const getSnapshot = () => now; // estable entre llamadas; subscribe() fija la hora y React vuelve a leer
const getServerSnapshot = () => 0; // en el servidor no hay hora: se muestra un marcador del mismo tamaño

/** Fecha y hora en vivo (hora de Colombia). */
export function Clock({ variant = "pill", className }: { variant?: "pill" | "hero" | "compact" | "banner"; className?: string }) {
  const t = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const d = t ? new Date(t) : null;
  const time = d ? timeFmt.format(d).replace(/\s?a\.\s?m\./, "\u00a0a.\u00a0m.").replace(/\s?p\.\s?m\./, "\u00a0p.\u00a0m.") : "";
  if (variant === "hero") {
    return (
      <div className={clsx("text-right", className)} aria-live="off">
        <div className={clsx("tabular whitespace-nowrap text-[26px] font-semibold leading-none tracking-tight", !d && "invisible")}>{d ? time : "00:00:00 a. m."}</div>
        <div className="mt-1 whitespace-nowrap text-[13px] text-ink-2 first-letter:uppercase">{d ? dateFmt.format(d) : " "}</div>
      </div>
    );
  }
  if (variant === "banner") {
    // Sobre la foto del banner del Inicio: texto blanco, fecha arriba y hora abajo
    return (
      <div className={clsx("text-white", className)} aria-live="off">
        <div className="whitespace-nowrap text-[13px] font-medium text-white/85 first-letter:uppercase">{d ? dateFmt.format(d) : "\u00a0"}</div>
        <div className={clsx("tabular whitespace-nowrap text-[15px] font-semibold", !d && "invisible")}>{d ? time : "00:00:00 a. m."}</div>
      </div>
    );
  }
  if (variant === "compact") {
    return <span className={clsx("tabular whitespace-nowrap text-[12px] font-medium text-ink-2 first-letter:uppercase", className)}>{d ? `${shortDateFmt.format(d)} · ${time}` : " "}</span>;
  }
  return (
    <div className={clsx("inline-flex items-center gap-3 rounded-full border border-line bg-surface px-3.5 py-1.5 text-[13px] shadow-card", className)}>
      <span className="flex items-center gap-1.5 whitespace-nowrap text-ink-2"><CalendarDays className="size-3.5" /><span className="first-letter:uppercase">{d ? dateFmt.format(d) : " "}</span></span>
      <span className="h-3.5 w-px bg-line" />
      <span className="tabular flex items-center gap-1.5 whitespace-nowrap font-semibold"><ClockIcon className="size-3.5 text-ink-2" /><span className={clsx(!d && "invisible")}>{d ? time : "00:00:00 a. m."}</span></span>
    </div>
  );
}
