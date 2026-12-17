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

export type Bar = { key: string; label: string; total: number; count?: number; prev?: number; title?: string };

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
 * Gráfica de la tarjeta verde del Resumen (sobre fondo de color). Barras blancas anchas con esquinas
 * redondeadas arriba y altura mínima visible; el día (u hora) actual en blanco sólido; el monto encima
 * de la barra más alta y de la de hoy; la línea punteada del promedio con su etiqueta; el período
 * anterior como contorno punteado tenue detrás de cada barra; etiquetas abajo (menos si no caben) y un
 * tooltip con monto, ventas y comparación al pasar el mouse, tocar o enfocar con el teclado.
 * Incluye la tabla para lectores de pantalla.
 */
export function HeroBars({ data, current, caption, unitLabel = "día", prevLabel = "Período anterior" }: {
  data: Bar[]; current?: string; caption: string; unitLabel?: string; prevLabel?: string;
}) {
  const n = data.length;
  const cur = data.findIndex((d) => d.key === current);
  const upto = cur >= 0 ? data.slice(0, cur + 1) : data; // el promedio no cuenta horas que aún no llegan
  const avg = upto.length ? upto.reduce((s, d) => s + Math.max(0, d.total), 0) / upto.length : 0;
  const dense = n > 14;
  // El período anterior solo se dibuja si hay pocas barras (en 30 días sería ruido); el tooltip lo muestra siempre
  const hasPrev = data.some((d) => (d.prev ?? 0) > 0);
  const ghost = hasPrev && !dense;
  const max = Math.max(1, ...data.map((d) => d.total), ...(ghost ? data.map((d) => d.prev ?? 0) : []));
  const top = max * 1.28; // aire arriba para el monto de la barra más alta
  const pct = (v: number) => (Math.max(0, v) / top) * 100;
  const h = (v: number) => `${pct(v)}%`;
  const every = Math.max(1, Math.ceil(n / 8));
  const everySm = Math.max(1, Math.ceil(n / 7));
  const short = (v: number) => {
    const p = v / 100;
    return p >= 1e6 ? `$ ${(p / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 1 })} M` : p >= 1e3 ? `$ ${Math.round(p / 1e3).toLocaleString("es-CO")} mil` : formatMoney(v);
  };
  // Etiqueta cada `every` barras (menos en el celular) y nunca pegada a la del día actual
  const lg = (i: number) => i % every === 0 && !(cur >= 0 && Math.abs(i - cur) < every);
  const sm = (i: number) => i % everySm === 0 && !(cur >= 0 && Math.abs(i - cur) < everySm);
  // Montos encima de las barras: la más alta y la de hoy. Si están pegadas y a una altura parecida, solo la más alta.
  const best = data.reduce((b, d, i) => (d.total > data[b].total ? i : b), 0);
  const valued = new Set<number>();
  if (data[best].total > 0) valued.add(best);
  if (cur >= 0 && cur !== best && data[cur].total > 0) {
    const near = Math.abs(best - cur) < Math.max(2, Math.ceil(n / 5));
    if (!near || data[best].total - data[cur].total > max * 0.3) valued.add(cur);
  }
  const isNow = (i: number) => i === cur;
  const delta = (a: number, b: number) => (b > 0 ? (a - b) / b : null);
  const pctFmt = new Intl.NumberFormat("es-CO", { style: "percent", maximumFractionDigits: 0 });

  return (
    <figure className="mt-5">
      {ghost && (
        <div className="mb-1.5 flex justify-end gap-3 text-[11px] text-white/85" aria-hidden>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-white/80" />Actual</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border-[1.5px] border-dashed border-white/80" />{prevLabel}</span>
        </div>
      )}
      <div className="relative h-32 md:h-40">
        {/* Línea de promedio: punteada, con etiqueta legible (pastilla blanca) */}
        {avg > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-white/80" style={{ bottom: h(avg) }}>
            <span className="tabular absolute -top-[11px] left-0 rounded-full bg-white px-2 text-[11px] font-semibold leading-5 text-[#1d7a37] shadow-sm">Promedio {short(avg)}</span>
          </div>
        )}
        <div className="absolute inset-0 flex items-end border-b border-white/40">
          {data.map((d, i) => {
            const now = isNow(i);
            const future = cur >= 0 && i > cur;
            const align = i < n * 0.25 ? "left-0" : i > n * 0.75 ? "right-0" : "left-1/2 -translate-x-1/2";
            const dv = d.prev !== undefined ? delta(d.total, d.prev) : null;
            return (
              <div key={d.key} tabIndex={0}
                aria-label={`${d.title ?? d.label}: ${formatMoney(d.total)}${d.count !== undefined ? `, ${d.count} ${d.count === 1 ? "venta" : "ventas"}` : ""}${hasPrev && d.prev !== undefined ? `; ${prevLabel.toLowerCase()}: ${formatMoney(d.prev)}` : ""}`}
                className="group relative flex h-full min-w-0 flex-1 cursor-default items-end justify-center outline-none">
                <div className="absolute inset-y-0 inset-x-[6%] rounded-lg group-hover:bg-white/[0.07] group-focus-visible:bg-white/10" />
                {/* Período anterior: contorno punteado tenue (en gráficas densas, solo el tope) */}
                {ghost && (d.prev ?? 0) > 0 && (
                  <div aria-hidden className="absolute bottom-0 w-[72%] max-w-14 rounded-t-[7px] border-[1.5px] border-b-0 border-dashed border-white/55"
                    style={{ height: h(d.prev ?? 0) }} />
                )}
                <div className={clsx("relative transition", dense ? "w-[64%] rounded-t-[3px]" : "w-[58%] max-w-11 rounded-t-[7px]",
                  now ? "bg-white shadow-[0_0_16px_rgb(255_255_255/0.5)]" : "bg-white/60 group-hover:bg-white/80",
                  d.total <= 0 && (future ? "!bg-white/15" : "!bg-white/30"))}
                  style={{ height: h(d.total), minHeight: d.total > 0 ? 6 : 3 }} />
                {valued.has(i) && (
                  <span aria-hidden className={clsx("tabular pointer-events-none absolute z-20 whitespace-nowrap rounded-full bg-[#1b7f37]/70 px-1.5 text-[11px] font-semibold leading-[18px] text-white", i === n - 1 ? "right-0" : i === 0 ? "left-0" : "left-1/2 -translate-x-1/2")}
                    style={{ bottom: `calc(${h(Math.max(d.total, ghost ? d.prev ?? 0 : 0))} + 4px)` }}>{short(d.total)}</span>
                )}
                {/* Tooltip */}
                <div className={clsx("pointer-events-none absolute z-20 hidden min-w-36 whitespace-nowrap rounded-xl bg-white px-3 py-2 text-xs text-ink shadow-xl ring-1 ring-black/5 group-hover:block group-focus:block", align)}
                  style={{ bottom: `calc(${Math.min(pct(Math.max(d.total, ghost ? d.prev ?? 0 : 0)), 70)}% + 24px)` }}>
                  <div className="text-ink-2 first-letter:uppercase">{d.title ?? d.label}{now ? (unitLabel === "hora" ? " · esta hora" : " · hoy") : ""}</div>
                  <div className="tabular text-[15px] font-semibold">{formatMoney(d.total)}</div>
                  {d.count !== undefined && <div className="text-ink-2">{d.count} {d.count === 1 ? "venta" : "ventas"}</div>}
                  {hasPrev && d.prev !== undefined && (
                    <div className="tabular mt-1.5 flex items-center justify-between gap-3 border-t border-line pt-1.5 text-ink-2">
                      <span>{prevLabel}: {formatMoney(d.prev)}</span>
                      {dv !== null && Math.abs(dv) >= 0.005 && <span className={clsx("font-semibold", dv > 0 ? "text-[#248a3d]" : "text-danger")}>{dv > 0 ? "+" : "−"}{pctFmt.format(Math.abs(dv))}</span>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {/* Etiquetas: en el celular se muestran menos para que no se monten */}
      <div className="mt-1.5 flex text-[11px] text-white/85" aria-hidden>
        {data.map((d, i) => (
          <div key={d.key} className="relative h-4 min-w-0 flex-1">
            {(i === cur || lg(i) || sm(i)) && (
              <span className={clsx("absolute whitespace-nowrap", i === n - 1 && i === cur ? "right-0" : "left-1/2 -translate-x-1/2", i === cur ? "font-semibold text-white" : [!sm(i) && "max-md:hidden", !lg(i) && "md:hidden"])}>
                {i === cur && unitLabel !== "hora" ? "Hoy" : d.label}
              </span>
            )}
          </div>
        ))}
      </div>
      <figcaption className="sr-only">{caption}</figcaption>
      <table className="sr-only"><tbody>{data.map((d) => <tr key={d.key}><th>{d.title ?? d.label}</th><td>{formatMoney(d.total)}</td>{d.count !== undefined && <td>{d.count} ventas</td>}{hasPrev && <td>{prevLabel}: {formatMoney(d.prev ?? 0)}</td>}</tr>)}</tbody></table>
    </figure>
  );
}
