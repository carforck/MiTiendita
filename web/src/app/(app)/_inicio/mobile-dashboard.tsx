import Link from "next/link";
import clsx from "clsx";
import {
  ArrowDownRight, ArrowUpRight, Boxes, ChevronRight, HandCoins, CircleCheck, Hourglass, Minus, PackagePlus, Percent, Receipt,
  ReceiptText, ShoppingBag, ShoppingBasket, Truck, Wallet, type LucideIcon,
} from "lucide-react";
import { IconTile, TINT } from "@/components/icons";
import { BarChart, Donut, ShareBars } from "@/components/charts";
import { categoryLook } from "@/domain/expenses";
import { formatMoney, formatTime } from "@/lib/format";
import type { dashboardRange, Range } from "@/server/reports";

type Data = Awaited<ReturnType<typeof dashboardRange>>;
type Series = { key: string; label: string; total: number; count: number; title?: string }[];

export const HERO_LABEL: Record<Range, string> = { hoy: "Vendido hoy", "7d": "Vendido en 7 días", "30d": "Vendido en 30 días", mes: "Vendido este mes" };
export const METHOD_COLOR: Record<string, keyof typeof TINT> = { Efectivo: "green", "Datáfono": "indigo", Transferencia: "teal" };
const pct = new Intl.NumberFormat("es-CO", { style: "percent", maximumFractionDigits: 0 });

/**
 * Resumen del administrador pensado para el celular: primero la cifra que importa, luego qué hacer y qué atender;
 * las gráficas van en un carrusel horizontal para no ocupar cuatro pantallas de alto.
 */
export function MobileDashboard({ d, range, series, vs, avg, prevAvg, lowCount }: {
  d: Data; range: Range; series: Series; vs: string; avg: number; prevAvg: number; lowCount: number;
}) {
  const marginPct = d.cur.net ? d.cur.margin / d.cur.net : 0;
  const alerts = buildAlerts(d, lowCount);

  return (
    <div className="space-y-5">
      <Hero label={HERO_LABEL[range]} value={d.cur.net} prev={d.prev.net} vs={vs} count={d.cur.count} series={series} />

      {/* Accesos rápidos, como en las apps de bancos */}
      <nav aria-label="Accesos rápidos" className="grid grid-cols-5 gap-1">
        <Quick href="/pos" icon={ShoppingBag} color="green" label="Vender" />
        <Quick href="/caja" icon={Wallet} color="orange" label="Caja" />
        <Quick href="/gastos" icon={ReceiptText} color="purple" label="Gasto" />
        <Quick href="/productos/nuevo" icon={PackagePlus} color="amber" label="Producto" />
        <Quick href="/compras/nueva" icon={Truck} color="teal" label="Compra" />
      </nav>

      <div className="grid grid-cols-2 gap-3">
        <Mini icon={Percent} color="indigo" label="Margen" value={formatMoney(d.cur.margin)} cur={d.cur.margin} prev={d.prev.margin} hint={`${Math.round(marginPct * 100)} % de las ventas`} />
        <Mini icon={Wallet} color="green" label="Utilidad" value={formatMoney(d.expenses.profit)} cur={d.expenses.profit} prev={d.expenses.prevProfit} hint="Margen − gastos" danger={d.expenses.profit < 0} />
        <Mini icon={Receipt} color="blue" label="Ventas" value={d.cur.count.toLocaleString("es-CO")} cur={d.cur.count} prev={d.prev.count} hint={range === "hoy" ? "transacciones" : `${(d.cur.count / d.days).toLocaleString("es-CO", { maximumFractionDigits: 1 })} por día`} />
        <Mini icon={ShoppingBasket} color="orange" label="Ticket promedio" value={formatMoney(avg)} cur={avg} prev={prevAvg} hint="por venta" />
      </div>
      <Link href="/clientes?f=por-cobrar" className="flex items-center gap-3 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line" data-testid="credit-card">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ff2d55] text-white"><HandCoins className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-ink-2">Fiado por cobrar</span>
          <span className="tabular block text-xl font-semibold tracking-tight">{formatMoney(d.credit.total)}</span>
          <span className="block truncate text-xs text-ink-2">{d.credit.count} {d.credit.count === 1 ? "cliente" : "clientes"} · fiado {formatMoney(d.credit.sold)} · abonos {formatMoney(d.credit.paid)}</span>
        </span>
        <ChevronRight className="size-4 shrink-0 text-ink-3" />
      </Link>

      <section aria-labelledby="atender">
        <h2 id="atender" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Para atender</h2>
        <AlertList alerts={alerts} />
      </section>

      {/* Gráficas: se pasan con el dedo */}
      <section aria-labelledby="graficas">
        <h2 id="graficas" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Cómo va la tienda <span className="font-normal normal-case tracking-normal">· desliza →</span></h2>
        <div data-no-swipe className="relative -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <Slide title={range === "hoy" ? "Ventas por hora" : "Ventas por día"}>
            <BarChart data={series} caption="Ventas netas del período" height={150} maxLabels={7} />
          </Slide>
          <Slide title="Cobrado por método">
            <Donut label="Cobrado" size={120} items={d.byMethod.map((m) => ({ name: m.name, total: m.total, color: METHOD_COLOR[m.name] ?? "blue" }))} />
          </Slide>
          <Slide title="Por categoría">
            <Donut label="Vendido" size={120} items={d.byCategory.slice(0, 6)} />
          </Slide>
          <Slide title="Horas pico">
            <BarChart data={d.byHour.map((h) => ({ ...h, title: `${h.label} (${h.count} ventas)` }))} kind="count" unit="ventas/día" color="bg-[#5856d6]" height={150} maxLabels={5} caption="Promedio de ventas por día según la hora" />
          </Slide>
          <Slide title={`Gastos · ${formatMoney(d.expenses.cur.approved)}`}>
            {d.expenses.byCategory.length ? (
              <ShareBars items={d.expenses.byCategory.map((c) => { const l = categoryLook("expense", c.category); return { name: l.label, total: c.total, color: l.color, icon: l.icon }; })} />
            ) : <p className="text-sm text-ink-2">Sin gastos aprobados en el período.</p>}
          </Slide>
        </div>
      </section>

      {d.top.length > 0 && (
        <section aria-labelledby="top">
          <h2 id="top" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Más vendidos</h2>
          <ol data-no-swipe className="relative -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {d.top.map((t, i) => (
              <li key={t.id} className="relative w-36 shrink-0 snap-start rounded-[var(--radius-card)] border border-line bg-surface p-3">
                <span className="absolute left-2 top-2 grid size-5 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">{i + 1}</span>
                <IconTile name={t.icon} color={t.color} size="lg" image={t.image} className="mx-auto" />
                <div className="mt-2 line-clamp-2 min-h-9 text-[13px] leading-tight">{t.name}</div>
                <div className="tabular mt-1 flex items-baseline justify-between text-xs"><span className="text-ink-2">{t.qty} u</span><span className="font-semibold">{formatMoney(t.total)}</span></div>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

export type Alert = { href: string; icon: LucideIcon; color: keyof typeof TINT; title: string; detail: string };
/** Lo que el dueño debería atender ahora: stock bajo, gastos por aprobar, pagos rechazados y cajas abiertas. */
export function buildAlerts(d: Data, lowCount: number): Alert[] {
  const alerts: Alert[] = [];
  if (lowCount) alerts.push({ href: "/productos", icon: Boxes, color: "amber", title: `${lowCount} ${lowCount === 1 ? "producto" : "productos"} con stock bajo`, detail: d.lowStock.slice(0, 2).map((p) => p.name).join(", ") + (lowCount > 2 ? "…" : "") });
  if (d.receivables.count) alerts.push({ href: "/clientes?f=por-cobrar", icon: HandCoins, color: "pink", title: `Por cobrar: ${formatMoney(d.receivables.total)} en ${d.receivables.count} ${d.receivables.count === 1 ? "cliente" : "clientes"}`, detail: "Fiado pendiente · mira quién debe y cóbrale por WhatsApp" });
  if (d.expenses.pending.count) alerts.push({ href: "/gastos?f=pendientes", icon: Hourglass, color: "purple", title: `${d.expenses.pending.count} ${d.expenses.pending.count === 1 ? "gasto" : "gastos"} por aprobar`, detail: formatMoney(d.expenses.pending.total) });
  if (d.expenses.cur.supplierRejected) alerts.push({ href: "/gastos", icon: ReceiptText, color: "red", title: "Pagos rechazados por revisar", detail: `${formatMoney(d.expenses.cur.supplierRejected)} salieron de la caja` });
  for (const c of d.openCash) alerts.push({ href: "/caja", icon: Wallet, color: "orange", title: `Caja de ${c.name.split(" ")[0]} abierta`, detail: `Desde las ${formatTime(c.openedAt)}` });
  return alerts;
}

export function AlertList({ alerts }: { alerts: Alert[] }) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
      {alerts.length === 0 ? (
        <div className="flex items-center gap-3 px-4 py-3.5 text-sm"><CircleCheck className="size-5 text-ok" /> Todo en orden. No hay nada pendiente.</div>
      ) : alerts.map((a) => (
        <Link key={a.title} href={a.href} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-surface-2 active:bg-surface-2">
          <span className={clsx("grid size-8 shrink-0 place-items-center rounded-[9px] text-white", TINT[a.color].solid)}><a.icon className="size-4" /></span>
          <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium">{a.title}</span><span className="block truncate text-xs text-ink-2">{a.detail}</span></span>
          <ChevronRight className="size-4 shrink-0 text-ink-3" />
        </Link>
      ))}
    </div>
  );
}

export function Hero({ label, value, prev, vs, count, series }: { label: string; value: number; prev: number; vs: string; count: number; series: Series }) {
  const d = prev ? (value - prev) / Math.abs(prev) : null;
  const max = Math.max(1, ...series.map((s) => s.total));
  const Icon = d === null || Math.abs(d) < 0.005 ? Minus : d > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#34c759] to-[#1a8f3c] p-5 text-white shadow-lg shadow-[#34c759]/25">
      <div className="text-[13px] font-medium text-white/85">{label}</div>
      <div className="tabular mt-1 text-[34px] font-bold leading-none tracking-tight">{formatMoney(value)}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-white/90">
        {d !== null && <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-2 py-0.5 font-semibold"><Icon className="size-3.5" />{d > 0 ? "+" : d < 0 ? "−" : ""}{pct.format(Math.abs(d))}</span>}
        <span>{d === null ? "Sin datos para comparar" : vs} · {count.toLocaleString("es-CO")} {count === 1 ? "venta" : "ventas"}</span>
      </div>
      {/* Mini gráfica del período */}
      <div className="mt-4 flex h-12 items-end gap-[3px]" aria-hidden>
        {series.map((s) => <span key={s.key} className="flex-1 rounded-t-[3px] bg-white/35" style={{ height: `${Math.max(4, (s.total / max) * 100)}%` }} />)}
      </div>
    </div>
  );
}

function Quick({ href, icon: Icon, color, label }: { href: string; icon: LucideIcon; color: keyof typeof TINT; label: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1.5 rounded-2xl py-1 text-[12px] font-medium text-ink active:bg-surface-2">
      <span className={clsx("grid size-12 place-items-center rounded-full text-white shadow-sm", TINT[color].solid)}><Icon className="size-[22px]" /></span>
      {label}
    </Link>
  );
}

function Mini({ icon: Icon, color, label, value, cur, prev, hint, danger }: {
  icon: LucideIcon; color: keyof typeof TINT; label: string; value: string; cur: number; prev: number; hint: string; danger?: boolean;
}) {
  const d = prev ? (cur - prev) / Math.abs(prev) : null;
  const flat = d === null || Math.abs(d) < 0.005;
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-3.5">
      <div className="flex items-center justify-between">
        <span className={clsx("grid size-7 place-items-center rounded-[8px] text-white", TINT[color].solid)}><Icon className="size-4" /></span>
        {d !== null && (
          <span className={clsx("tabular rounded-full px-1.5 py-0.5 text-[11px] font-semibold", flat ? "bg-black/[0.05] text-ink-2" : d > 0 ? "bg-ok/12 text-[#248a3d]" : "bg-danger/10 text-danger")}>
            {flat ? "0 %" : `${d > 0 ? "+" : "−"}${pct.format(Math.abs(d))}`}
          </span>
        )}
      </div>
      <div className="mt-2 text-xs text-ink-2">{label}</div>
      <div className={clsx("tabular truncate text-[19px] font-semibold tracking-tight", danger && "text-danger")}>{value}</div>
      <div className="truncate text-[11px] text-ink-3">{hint}</div>
    </div>
  );
}

function Slide({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="w-[86%] shrink-0 snap-center rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}
