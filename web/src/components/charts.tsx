import clsx from "clsx";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { IconTile, tint } from "@/components/icons";

const compact = new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat("es-CO", { style: "percent", maximumFractionDigits: 0 });

/** Máximo "bonito" del eje (1, 2, 2.5, 5 × 10^n) y sus marcas. */
function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

export type Bar = { key: string; label: string; total: number; count?: number; title?: string };

/**
 * Barras verticales de una sola serie: un color, extremos redondeados, cuadrícula tenue y
 * tooltip al pasar el mouse o con el foco del teclado. Incluye la tabla para lectores de pantalla.
 */
export function BarChart({ data, kind = "money", color = "bg-accent", height = 200, unit, caption, maxLabels = 10 }: {
  data: Bar[]; kind?: "money" | "count"; color?: string; height?: number; unit?: string; caption: string; maxLabels?: number;
}) {
  const ticks = niceTicks(Math.max(...data.map((d) => d.total), 0));
  const top = ticks[ticks.length - 1];
  const fmtAxis = (v: number) => (kind === "money" ? `$ ${compact.format(v / 100)}` : compact.format(v));
  const fmt = (v: number) => (kind === "money" ? formatMoney(v) : `${v.toLocaleString("es-CO", { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ""}`);
  const every = Math.max(1, Math.ceil(data.length / maxLabels));
  return (
    <figure className="pt-3">
      <div className="flex gap-2" style={{ height }}>
        {/* Eje Y */}
        <div className="tabular relative w-12 shrink-0 text-right text-[11px] text-ink-2" aria-hidden>
          {ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>{fmtAxis(t)}</span>)}
        </div>
        <div className="relative min-w-0 flex-1">
          {ticks.map((t) => <div key={t} aria-hidden className={clsx("absolute inset-x-0 border-t", t === 0 ? "border-ink-3/60" : "border-dashed border-line")} style={{ bottom: `${(t / top) * 100}%` }} />)}
          <div className="absolute inset-0 flex items-end gap-[3px] px-0.5">
            {data.map((d) => (
              <div key={d.key} tabIndex={0} aria-label={`${d.title ?? d.label}: ${fmt(d.total)}`} className="group relative flex h-full flex-1 items-end justify-center outline-none">
                <div className="absolute inset-x-0 bottom-0 top-0 rounded-md group-hover:bg-black/[0.03] group-focus-visible:bg-black/[0.05]" />
                <div className={clsx("relative w-full max-w-9 rounded-t-[4px] transition group-hover:brightness-110", color)} style={{ height: `${(Math.max(d.total, 0) / top) * 100}%`, minHeight: d.total > 0 ? 2 : 0 }} />
                <div className="pointer-events-none absolute z-20 hidden whitespace-nowrap rounded-xl bg-ink px-3 py-2 text-xs text-white shadow-lg group-hover:block group-focus-visible:block" style={{ bottom: `calc(${(Math.max(d.total, 0) / top) * 100}% + 6px)` }}>
                  <div className="text-white/70">{d.title ?? d.label}</div>
                  <div className="tabular text-sm font-semibold">{fmt(d.total)}</div>
                  {d.count !== undefined && kind === "money" && <div className="text-white/70">{d.count} {d.count === 1 ? "venta" : "ventas"}</div>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {/* Eje X */}
      <div className="ml-14 mt-1.5 flex gap-[3px] px-0.5 text-[11px] text-ink-2" aria-hidden>
        {data.map((d, i) => <div key={d.key} className="relative h-4 min-w-0 flex-1">{i % every === 0 && <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap capitalize">{d.label}</span>}</div>)}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <table className="sr-only"><tbody>{data.map((d) => <tr key={d.key}><th>{d.title ?? d.label}</th><td>{fmt(d.total)}</td></tr>)}</tbody></table>
    </figure>
  );
}

/** Barras horizontales de participación, con nombre y valor escritos (el color solo acompaña). */
export function ShareBars({ items }: { items: { name: string; total: number; color: string; icon?: string }[] }) {
  const sum = items.reduce((s, i) => s + Math.max(i.total, 0), 0);
  const max = Math.max(...items.map((i) => i.total), 1);
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.name} className="flex items-center gap-3">
          {i.icon && <IconTile name={i.icon} color={i.color} size="sm" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate">{i.name}</span>
              <span className="tabular shrink-0"><b className="font-semibold">{formatMoney(i.total)}</b> <span className="text-xs text-ink-2">{sum ? pct.format(i.total / sum) : "0 %"}</span></span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/[0.05]">
              <div className={clsx("h-full rounded-full", tint(i.color).solid)} style={{ width: `${(Math.max(i.total, 0) / max) * 100}%` }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Variación frente al período anterior: flecha + signo + texto (no solo color). */
export function Delta({ cur, prev, label }: { cur: number; prev: number; label: string }) {
  if (!prev) return <span className="text-xs text-ink-2">Sin datos para comparar {label}</span>;
  const d = (cur - prev) / Math.abs(prev);
  const flat = Math.abs(d) < 0.005;
  const Icon = flat ? Minus : d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span className={clsx("inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold", flat ? "bg-black/[0.05] text-ink-2" : d > 0 ? "bg-ok/12 text-[#248a3d]" : "bg-danger/10 text-danger")}>
        <Icon className="size-3.5" />{flat ? "0 %" : `${d > 0 ? "+" : "−"}${pct.format(Math.abs(d))}`}
      </span>
      <span className="text-ink-2">{label}</span>
    </span>
  );
}

const HEX: Record<string, string> = {
  blue: "#007aff", green: "#34c759", red: "#ff3b30", orange: "#ff9500", amber: "#ffb800",
  pink: "#ff2d55", purple: "#af52de", teal: "#30b0c7", indigo: "#5856d6", gray: "#8e8e93",
};

/**
 * Dona de participación (métodos de pago, categorías): total en el centro, leyenda con nombre, % y valor
 * (la identidad nunca depende solo del color). Cada segmento muestra su detalle al pasar el mouse.
 */
export function Donut({ items, label = "Total", size = 148 }: { items: { name: string; total: number; color: string }[]; label?: string; size?: number }) {
  const data = items.filter((i) => i.total > 0);
  const sum = data.reduce((s, i) => s + i.total, 0);
  const r = 42, c = 2 * Math.PI * r, gap = data.length > 1 ? 1.2 : 0;
  // Inicio de cada segmento: suma de los anteriores
  const offsets = data.map((_, k) => data.slice(0, k).reduce((t, x) => t + (x.total / sum) * c, 0));
  return (
    <div className="flex flex-col items-center gap-4">
      <figure className="relative shrink-0" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${label}: ${formatMoney(sum)}`}>
          <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(0,0,0,0.05)" strokeWidth="12" />
          {data.map((i, k) => {
            const len = (i.total / sum) * c;
            return (
              <circle key={i.name} cx="50" cy="50" r={r} fill="none" stroke={HEX[i.color] ?? HEX.blue} strokeWidth="12"
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${c}`} strokeDashoffset={-offsets[k]} className="transition-opacity hover:opacity-80">
                <title>{`${i.name}: ${formatMoney(i.total)} (${pct.format(i.total / sum)})`}</title>
              </circle>
            );
          })}
        </svg>
        <figcaption className="absolute inset-0 grid place-content-center text-center">
          <span className="text-[11px] text-ink-2">{label}</span>
          <span className="tabular text-[15px] font-semibold">{`$ ${compact.format(sum / 100)}`}</span>
        </figcaption>
      </figure>
      <ul className="w-full min-w-0 flex-1 space-y-2 text-sm">
        {data.length === 0 && <li className="text-ink-2">Sin datos en el período.</li>}
        {data.map((i) => (
          <li key={i.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: HEX[i.color] ?? HEX.blue }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{i.name}</span>
            <span className="tabular text-xs text-ink-2">{pct.format(i.total / sum)}</span>
            <span className="tabular shrink-0 text-right font-medium">{formatMoney(i.total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Mini gráfica de la tarjeta verde del Resumen (sobre fondo de color): barras blancas con esquinas
 * redondeadas arriba y altura mínima visible, el día (u hora) actual resaltado, la línea punteada
 * del promedio con su monto, etiquetas abajo (menos si no caben) y tooltip con monto y ventas al
 * pasar el mouse, tocar o enfocar con el teclado. Incluye la tabla para lectores de pantalla.
 */
export function HeroBars({ data, current, caption, unitLabel = "día" }: { data: Bar[]; current?: string; caption: string; unitLabel?: string }) {
  const cur = data.findIndex((d) => d.key === current);
  const upto = cur >= 0 ? data.slice(0, cur + 1) : data; // el promedio no cuenta horas que aún no llegan
  const avg = upto.length ? upto.reduce((s, d) => s + Math.max(0, d.total), 0) / upto.length : 0;
  const max = Math.max(1, ...data.map((d) => d.total));
  const top = max * 1.08; // aire arriba de la barra más alta
  const h = (v: number) => `${(Math.max(0, v) / top) * 100}%`;
  const every = Math.max(1, Math.ceil(data.length / 8));
  const everySm = Math.max(1, Math.ceil(data.length / 7));
  const short = (v: number) => `$ ${compact.format(v / 100)}`;
  // Etiqueta cada `every` barras (menos en el celular) y nunca pegada a la del día actual
  const lg = (i: number) => i % every === 0 && !(cur >= 0 && Math.abs(i - cur) < every);
  const sm = (i: number) => i % everySm === 0 && !(cur >= 0 && Math.abs(i - cur) < everySm);
  return (
    <figure className="mt-4">
      <div className="relative h-24 md:h-28">
        {/* Línea de promedio: punteada, tenue, con su monto */}
        {avg > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-white/70" style={{ bottom: h(avg) }}>
            <span className="tabular absolute -top-[18px] right-0 rounded-full bg-black/20 px-1.5 text-[10px] font-medium leading-4 text-white">Prom. {short(avg)}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-end gap-[3px] border-b border-white/35">
          {data.map((d, i) => {
            const now = i === cur;
            const align = i < data.length * 0.2 ? "left-0" : i > data.length * 0.8 ? "right-0" : "left-1/2 -translate-x-1/2";
            return (
              <div key={d.key} tabIndex={0} aria-label={`${d.title ?? d.label}: ${formatMoney(d.total)}${d.count !== undefined ? `, ${d.count} ${d.count === 1 ? "venta" : "ventas"}` : ""}`}
                className="group relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center outline-none">
                <div className="absolute inset-0 rounded-md group-hover:bg-white/10 group-focus-visible:bg-white/15" />
                <div className={clsx("relative w-full max-w-6 rounded-t-[4px] transition", now ? "bg-white shadow-[0_0_12px_rgb(255_255_255/0.45)]" : "bg-white/45 group-hover:bg-white/70", d.total <= 0 && (cur >= 0 && i > cur ? "!bg-white/10" : "!bg-white/20"))}
                  style={{ height: h(d.total), minHeight: d.total > 0 ? 6 : 3 }} />
                <div className={clsx("pointer-events-none absolute z-20 hidden whitespace-nowrap rounded-xl bg-black/80 px-3 py-2 text-xs text-white shadow-lg backdrop-blur group-hover:block group-focus:block", align)}
                  style={{ bottom: `calc(${h(d.total)} + 8px)` }}>
                  <div className="text-white/70 first-letter:uppercase">{d.title ?? d.label}{now ? (unitLabel === "hora" ? " · esta hora" : " · hoy") : ""}</div>
                  <div className="tabular text-sm font-semibold">{formatMoney(d.total)}</div>
                  {d.count !== undefined && <div className="text-white/70">{d.count} {d.count === 1 ? "venta" : "ventas"}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* Etiquetas: en el celular se muestran menos para que no se monten */}
      <div className="mt-1.5 flex gap-[3px] text-[11px] text-white/80" aria-hidden>
        {data.map((d, i) => (
          <div key={d.key} className="relative h-4 min-w-0 flex-1">
            {(i === cur || lg(i) || sm(i)) && (
              <span className={clsx("absolute left-1/2 -translate-x-1/2 whitespace-nowrap", i === cur ? "font-semibold text-white" : [!sm(i) && "max-md:hidden", !lg(i) && "md:hidden"])}>
                {i === cur && unitLabel !== "hora" ? "Hoy" : d.label}
              </span>
            )}
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <table className="sr-only"><tbody>{data.map((d) => <tr key={d.key}><th>{d.title ?? d.label}</th><td>{formatMoney(d.total)}</td>{d.count !== undefined && <td>{d.count} ventas</td>}</tr>)}</tbody></table>
    </figure>
  );
}
