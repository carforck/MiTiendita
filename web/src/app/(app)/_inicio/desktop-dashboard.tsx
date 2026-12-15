import Link from "next/link";
import clsx from "clsx";
import { ArrowRight, HandCoins, Percent, Receipt, ShoppingBasket, Wallet } from "lucide-react";
import { IconTile, TINT } from "@/components/icons";
import { BarChart, Delta, Donut, ShareBars } from "@/components/charts";
import { Badge, Card } from "@/components/ui";
import { categoryLook } from "@/domain/expenses";
import { formatMoney, formatTime } from "@/lib/format";
import type { dashboardRange, Range } from "@/server/reports";
import { AlertList, buildAlerts, Hero, HERO_LABEL, METHOD_COLOR } from "./mobile-dashboard";

type Data = Awaited<ReturnType<typeof dashboardRange>>;
type Series = { key: string; label: string; total: number; count: number; title?: string }[];

const dayLong = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

/** Dashboard del administrador en tablet y escritorio: la cifra principal, qué atender y todo en gráficas. */
export function DesktopDashboard({ d, range, series, vs, avg, prevAvg, lowCount, period }: {
  d: Data; range: Range; series: Series; vs: string; avg: number; prevAvg: number; lowCount: number; period: string;
}) {
  const marginPct = d.cur.net ? d.cur.margin / d.cur.net : 0;
  const best = d.series.reduce((b, s) => (s.total > b.total ? s : b), d.series[0]);
  const peak = d.byHour.reduce((b, s) => (s.count > b.count ? s : b), d.byHour[0]);
  const hour = (l: string) => l.replace("a", " a. m.").replace("p", " p. m.");

  return (
    <div className="space-y-4">
      {/* Fila 1: lo vendido (con su mini gráfica) y lo que hay que atender */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2"><Hero label={HERO_LABEL[range]} value={d.cur.net} prev={d.prev.net} vs={vs} count={d.cur.count} series={series} /></div>
        <section>
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Para atender</h2>
          <AlertList alerts={buildAlerts(d, lowCount)} />
        </section>
      </div>

      {/* Fila 2: indicadores */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <Kpi c="indigo" icon={<Percent className="size-4" />} label="Margen bruto" value={formatMoney(d.cur.margin)} delta={<Delta cur={d.cur.margin} prev={d.prev.margin} label={vs} />} hint={`${Math.round(marginPct * 100)} % sobre las ventas`} />
        <Kpi c="green" icon={<Wallet className="size-4" />} label="Utilidad" value={formatMoney(d.expenses.profit)} danger={d.expenses.profit < 0} delta={<Delta cur={d.expenses.profit} prev={d.expenses.prevProfit} label={vs} />} hint={`Margen − ${formatMoney(d.expenses.cur.approved)} en gastos`} />
        <Kpi c="blue" icon={<Receipt className="size-4" />} label="Transacciones" value={d.cur.count.toLocaleString("es-CO")} delta={<Delta cur={d.cur.count} prev={d.prev.count} label={vs} />} hint={range === "hoy" ? undefined : `${(d.cur.count / d.days).toLocaleString("es-CO", { maximumFractionDigits: 1 })} por día`} />
        <Kpi c="orange" icon={<ShoppingBasket className="size-4" />} label="Ticket promedio" value={formatMoney(avg)} delta={<Delta cur={avg} prev={prevAvg} label={vs} />} />
        <Link href="/clientes?f=por-cobrar" className="rounded-[var(--radius-card,1rem)] focus-visible:outline-2 focus-visible:outline-accent">
          <Kpi c="pink" icon={<HandCoins className="size-4" />} label="Fiado por cobrar" value={formatMoney(d.credit.total)}
            delta={<span className="text-xs text-ink-2">{d.credit.count} {d.credit.count === 1 ? "cliente debe" : "clientes deben"}{d.credit.overLimit ? ` · ${d.credit.overLimit} pasaron el cupo` : ""}</span>}
            hint={`En el período: fiado ${formatMoney(d.credit.sold)} · abonos ${formatMoney(d.credit.paid)}`} />
        </Link>
      </div>

      {/* Fila 3: ventas en el tiempo + cómo pagan */}
      <div className="grid gap-4 md:grid-cols-5 xl:grid-cols-3">
        <Card className="p-5 md:col-span-3 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">{range === "hoy" ? "Ventas netas por hora" : "Ventas netas por día"}</h2>
            {best && best.total > 0 && <span className="text-xs text-ink-2">Mejor {range === "hoy" ? "hora" : "día"}: <b className="font-medium text-ink">{range === "hoy" ? series.find((s) => s.key === best.key)?.title : dayLong.format(new Date(best.key))}</b> · {formatMoney(best.total)}</span>}
          </div>
          <BarChart data={series} caption={`Ventas netas ${range === "hoy" ? "por hora de hoy" : `por día, ${period}`}`} height={240} />
        </Card>
        <Card className="p-5 md:col-span-2 xl:col-span-1">
          <h2 className="mb-4 text-sm font-semibold">Cobrado por método</h2>
          <Donut label="Cobrado" items={d.byMethod.map((m) => ({ name: m.name, total: m.total, color: METHOD_COLOR[m.name] ?? "blue" }))} />
          {d.byChannel.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <div className="mb-2 text-xs font-medium text-ink-2">Transferencias por canal</div>
              <ul className="tabular space-y-1 text-sm">
                {d.byChannel.map((c) => <li key={c.name} className="flex justify-between"><span className="text-ink-2">{c.name}</span><span className="font-medium">{formatMoney(c.total)}</span></li>)}
              </ul>
            </div>
          )}
        </Card>
      </div>

      {/* Fila 4: qué se vende, cuándo y en qué se gasta */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Ventas por categoría</h2>
          <Donut label="Vendido" items={d.byCategory.slice(0, 6)} />
        </Card>
        <Card className="p-5">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Horas pico</h2>
            {peak && peak.count > 0 && <span className="text-xs text-ink-2">Más clientes: <b className="font-medium text-ink">{hour(peak.label)}</b></span>}
          </div>
          <BarChart data={d.byHour.map((h) => ({ ...h, title: `${hour(h.label)} (${h.count} ventas)` }))} kind="count" unit="ventas/día" color="bg-[#5856d6]" height={170} maxLabels={5} caption="Promedio de ventas por día según la hora" />
        </Card>
        <Card className="p-5 md:col-span-2 xl:col-span-1">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Gastos del período</h2>
            <span className="tabular text-sm font-semibold">{formatMoney(d.expenses.cur.approved)}</span>
          </div>
          {d.expenses.byCategory.length ? (
            <ShareBars items={d.expenses.byCategory.map((c) => { const l = categoryLook("expense", c.category); return { name: l.label, total: c.total, color: l.color, icon: l.icon }; })} />
          ) : <p className="text-sm text-ink-2">Sin gastos aprobados en el período.</p>}
          {d.expenses.cur.supplierCash > 0 && <p className="mt-3 border-t border-line pt-3 text-xs text-ink-2">Además se pagaron <b className="font-medium text-ink">{formatMoney(d.expenses.cur.supplierCash)}</b> a proveedores desde la caja (mercancía, no se restan de la utilidad).</p>}
        </Card>
      </div>

      {/* Fila 5: más vendidos con foto */}
      <Card className="p-5">
        <h2 className="mb-4 text-sm font-semibold">Más vendidos</h2>
        {d.top.length === 0 ? <p className="text-sm text-ink-2">Aún no hay ventas en el período.</p> : (
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            {d.top.map((t, i) => {
              const share = d.top[0].total ? t.total / d.top[0].total : 0;
              return (
                <li key={t.id} className="relative rounded-2xl border border-line p-3">
                  <span className="absolute left-2 top-2 grid size-5 place-items-center rounded-full bg-ink text-[11px] font-semibold text-white">{i + 1}</span>
                  <IconTile name={t.icon} color={t.color} size="lg" image={t.image} className="mx-auto" />
                  <div className="mt-2 line-clamp-2 min-h-9 text-[13px] leading-tight">{t.name}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.05]"><div className="h-full rounded-full bg-accent" style={{ width: `${share * 100}%` }} /></div>
                  <div className="tabular mt-1.5 flex items-baseline justify-between text-xs"><span className="text-ink-2">{t.qty} u</span><span className="font-semibold">{formatMoney(t.total)}</span></div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {/* Fila 6: inventario y cajas */}
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold"><h2>Stock bajo{lowCount ? ` · ${lowCount}` : ""}</h2><Link href="/productos" className="text-xs font-normal text-accent">Ver todo</Link></div>
          <ul className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2">
            {d.lowStock.map((p) => (
              <li key={p.id} className="flex items-center gap-3"><IconTile name={p.icon} color={p.color} size="sm" image={p.image} /><Link href={`/productos/${p.id}`} className="min-w-0 flex-1 truncate hover:underline">{p.name}</Link>{p.stock === 0 ? <Badge tone="danger">Agotado</Badge> : <Badge tone="warn">{p.stock} / mín {p.minStock}</Badge>}</li>
            ))}
            {d.lowStock.length === 0 && <li className="text-ink-2">Todo en orden.</li>}
          </ul>
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold"><h2>Cajas abiertas</h2><Link href="/caja" className="text-xs font-normal text-accent">Turnos</Link></div>
          <ul className="space-y-2 text-sm">
            {d.openCash.map((c) => <li key={c.id} className="flex justify-between"><span>{c.name}</span><span className="text-ink-2">desde {formatTime(c.openedAt)}</span></li>)}
            {d.openCash.length === 0 && <li className="text-ink-2">Ninguna caja abierta.</li>}
          </ul>
          <Link href="/auditoria" className="mt-4 flex items-center gap-1 text-sm text-accent">Ver auditoría <ArrowRight className="size-3.5" /></Link>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ c, icon, label, value, delta, hint, danger }: { c: keyof typeof TINT; icon: React.ReactNode; label: string; value: string; delta: React.ReactNode; hint?: string; danger?: boolean }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2"><span className={clsx("grid size-7 place-items-center rounded-[8px] text-white", TINT[c].solid)}>{icon}</span>{label}</div>
      <div className={clsx("tabular mt-2 text-[26px] font-semibold tracking-tight", danger && "text-danger")}>{value}</div>
      <div className="mt-1.5">{delta}</div>
      {hint && <div className="mt-1 text-xs text-ink-2">{hint}</div>}
    </Card>
  );
}
