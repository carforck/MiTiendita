import Link from "next/link";
import { redirect } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, CalendarRange, Factory, Hourglass, Percent, Receipt, ReceiptText, ShoppingBasket, TrendingUp, Wallet } from "lucide-react";
import { IconTile, TINT } from "@/components/icons";
import { requirePage } from "@/server/auth";
import { Clock } from "@/components/clock";
import { dashboardRange, RANGES, type Range } from "@/server/reports";
import { can } from "@/domain/permissions";
import { categoryLook } from "@/domain/expenses";
import { Badge, Card, PageHeader } from "@/components/ui";
import { BarChart, Delta, ShareBars } from "@/components/charts";
import { formatMoney, formatTime } from "@/lib/format";

export const metadata = { title: "Resumen" };
const METHOD_COLOR: Record<string, keyof typeof TINT> = { Efectivo: "green", "Datáfono": "indigo", Transferencia: "teal", Tarjeta: "indigo", Nequi: "pink", Daviplata: "red" };
const dayShort = new Intl.DateTimeFormat("es-CO", { weekday: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const user = await requirePage();
  if (!can(user.role, "report.view")) redirect(can(user.role, "sale.create") ? "/pos" : "/productos");
  const r = (await searchParams).r;
  const range: Range = RANGES.some((x) => x.id === r) ? (r as Range) : "7d";
  const d = await dashboardRange(can(user.role, "sale.view_all") ? null : user.id, range);
  const vs = range === "hoy" ? "vs ayer" : `vs ${d.days} días anteriores`;
  const avg = d.cur.count ? Math.round(d.cur.net / d.cur.count) : 0;
  const prevAvg = d.prev.count ? Math.round(d.prev.net / d.prev.count) : 0;
  const marginPct = d.cur.net ? d.cur.margin / d.cur.net : 0;
  const period = range === "hoy" ? dayLong.format(new Date(d.to)) : `${dateFmt.format(new Date(d.from))} – ${dateFmt.format(new Date(d.to))}`;
  const series = d.series.map((s) => range === "hoy" ? { ...s, title: `${s.label.replace("a", " a. m.").replace("p", " p. m.")}` } : {
    ...s, label: range === "7d" ? dayShort.format(new Date(s.key)) : String(Number(s.key.slice(8))), title: dayLong.format(new Date(s.key)),
  });
  const best = d.series.reduce((b, s) => (s.total > b.total ? s : b), d.series[0]);
  const peak = d.byHour.reduce((b, s) => (s.count > b.count ? s : b), d.byHour[0]);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader title="Resumen" subtitle={`Hola, ${user.name.split(" ")[0]}. Así va la tienda.`} actions={<Clock variant="hero" />} />

      {/* Filtro de período: una sola fila sobre todas las gráficas */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Período" className="inline-grid grid-cols-4 rounded-xl bg-black/[0.05] p-1 text-sm">
          {RANGES.map((x) => (
            <Link key={x.id} href={x.id === "7d" ? "/" : `/?r=${x.id}`} scroll={false} aria-current={x.id === range ? "page" : undefined}
              className={clsx("rounded-[9px] px-3.5 py-1.5 text-center font-medium transition", x.id === range ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>
              {x.label}
            </Link>
          ))}
        </nav>
        <span className="inline-flex items-center gap-1.5 text-sm text-ink-2 first-letter:uppercase"><CalendarRange className="size-4" /> {period}</span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Tile c="green"><TrendingUp className="size-4" /></Tile>} label="Ventas netas" value={formatMoney(d.cur.net)} delta={<Delta cur={d.cur.net} prev={d.prev.net} label={vs} />}
          hint={d.cur.returns ? `Descontadas ${formatMoney(d.cur.returns)} en devoluciones` : undefined} />
        <Kpi icon={<Tile c="indigo"><Percent className="size-4" /></Tile>} label="Margen bruto" value={formatMoney(d.cur.margin)} delta={<Delta cur={d.cur.margin} prev={d.prev.margin} label={vs} />}
          hint={`${Math.round(marginPct * 100)} % sobre las ventas`} />
        <Kpi icon={<Tile c="blue"><Receipt className="size-4" /></Tile>} label="Transacciones" value={d.cur.count.toLocaleString("es-CO")} delta={<Delta cur={d.cur.count} prev={d.prev.count} label={vs} />}
          hint={range === "hoy" ? undefined : `${(d.cur.count / d.days).toLocaleString("es-CO", { maximumFractionDigits: 1 })} por día`} />
        <Kpi icon={<Tile c="orange"><ShoppingBasket className="size-4" /></Tile>} label="Ticket promedio" value={formatMoney(avg)} delta={<Delta cur={avg} prev={prevAvg} label={vs} />} />
      </div>

      {/* Gastos y utilidad: margen bruto − gastos aprobados. Los pagos a proveedores van aparte (pagan mercancía). */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2"><Tile c="green"><Wallet className="size-4" /></Tile>Utilidad del período</div>
          <div className={clsx("tabular mt-2 text-[26px] font-semibold tracking-tight", d.expenses.profit < 0 && "text-danger")}>{formatMoney(d.expenses.profit)}</div>
          <div className="mt-1.5"><Delta cur={d.expenses.profit} prev={d.expenses.prevProfit} label={vs} /></div>
          <dl className="tabular mt-3 space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between"><dt className="text-ink-2">Margen bruto</dt><dd>{formatMoney(d.cur.margin)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-2">− Gastos aprobados</dt><dd className={d.expenses.cur.approved ? "text-danger" : undefined}>{formatMoney(d.expenses.cur.approved)}</dd></div>
          </dl>
          <p className="mt-2 text-xs text-ink-2">Los pagos a proveedores no se restan: son pago de mercancía.</p>
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2.5 text-sm font-semibold"><Tile c="purple"><ReceiptText className="size-4" /></Tile>Gastos del período</h2>
            <span className="tabular text-sm font-semibold">{formatMoney(d.expenses.cur.approved)}</span>
          </div>
          {d.expenses.byCategory.length ? (
            <ShareBars items={d.expenses.byCategory.map((c) => { const l = categoryLook("expense", c.category); return { name: l.label, total: c.total, color: l.color, icon: l.icon }; })} />
          ) : <p className="text-sm text-ink-2">Sin gastos aprobados en el período.</p>}
        </Card>
        <div className="grid gap-4">
          <Link href="/gastos?f=pendientes" className="block rounded-[var(--radius-card)] focus-visible:outline-2">
            <Card className="h-full p-5 transition hover:bg-surface-2">
              <div className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2"><Tile c="amber"><Hourglass className="size-4" /></Tile>Pendientes por aprobar</div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="tabular text-[26px] font-semibold tracking-tight">{d.expenses.pending.count.toLocaleString("es-CO")}</span>
                <span className="tabular text-sm text-ink-2">{formatMoney(d.expenses.pending.total)}</span>
              </div>
              <span className="mt-1 inline-flex items-center gap-1 text-xs text-accent">Revisar gastos <ArrowRight className="size-3" /></span>
            </Card>
          </Link>
          <Card className="p-5">
            <div className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2"><Tile c="indigo"><Factory className="size-4" /></Tile>Pagado a proveedores desde caja</div>
            <div className="tabular mt-2 text-[26px] font-semibold tracking-tight">{formatMoney(d.expenses.cur.supplierCash)}</div>
            <div className="mt-1 text-xs text-ink-2">
              Cajón y fondo aparte{d.expenses.cur.supplierRejected ? `, incluye ${formatMoney(d.expenses.cur.supplierRejected)} rechazados a revisar` : ""}
              {d.expenses.cur.supplierOther ? ` · además ${formatMoney(d.expenses.cur.supplierOther)} por transferencia u otro` : ""}
            </div>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">{range === "hoy" ? "Ventas netas por hora" : "Ventas netas por día"}</h2>
            {best && best.total > 0 && <span className="text-xs text-ink-2">Mejor {range === "hoy" ? "hora" : "día"}: <b className="font-medium text-ink">{range === "hoy" ? series.find((s) => s.key === best.key)?.title : dayLong.format(new Date(best.key))}</b> · {formatMoney(best.total)}</span>}
          </div>
          <BarChart data={series} caption={`Ventas netas ${range === "hoy" ? "por hora de hoy" : `por día, ${period}`}`} height={220} />
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Cobrado por método</h2>
          <ShareBars items={d.byMethod.filter((m) => m.total > 0 || ["Efectivo", "Datáfono", "Transferencia"].includes(m.name)).map((m) => ({ name: m.name, total: m.total, color: METHOD_COLOR[m.name] ?? "blue" }))} />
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

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-4 text-sm font-semibold">Ventas por categoría</h2>
          {d.byCategory.length ? <ShareBars items={d.byCategory} /> : <p className="text-sm text-ink-2">Sin ventas en el período.</p>}
        </Card>
        <Card className="p-5">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Horas pico</h2>
            {peak && peak.count > 0 && <span className="text-xs text-ink-2">Más clientes: <b className="font-medium text-ink">{peak.label.replace("a", " a. m.").replace("p", " p. m.")}</b></span>}
          </div>
          <BarChart data={d.byHour.map((h) => ({ ...h, title: `${h.label.replace("a", " a. m.").replace("p", " p. m.")} (${h.count} ventas)` }))} kind="count" unit="ventas/día" color="bg-[#5856d6]" height={150} maxLabels={5} caption="Promedio de ventas por día según la hora" />
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Más vendidos</h2>
          {d.top.length === 0 ? <p className="text-sm text-ink-2">Aún no hay ventas.</p> : (
            <ol className="tabular space-y-2.5 text-sm">
              {d.top.map((t, i) => (
                <li key={t.id} className="flex items-center gap-3"><span className="w-3 text-ink-2">{i + 1}</span><IconTile name={t.icon} color={t.color} size="sm" image={t.image} /><span className="min-w-0 flex-1 truncate">{t.name}</span><span className="text-xs text-ink-2">{t.qty} u</span><span className="w-20 text-right font-medium">{formatMoney(t.total)}</span></li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold"><h2>Stock bajo</h2><Link href="/productos" className="text-xs font-normal text-accent">Ver todo</Link></div>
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

function Kpi({ icon, label, value, delta, hint }: { icon: React.ReactNode; label: string; value: string; delta: React.ReactNode; hint?: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2.5 text-[13px] font-medium text-ink-2">{icon}{label}</div>
      <div className="tabular mt-2 text-[26px] font-semibold tracking-tight">{value}</div>
      <div className="mt-1.5">{delta}</div>
      {hint && <div className="mt-1 text-xs text-ink-2">{hint}</div>}
    </Card>
  );
}

function Tile({ c, children }: { c: keyof typeof TINT; children: React.ReactNode }) {
  return <span className={`grid size-7 place-items-center rounded-[8px] text-white ${TINT[c].solid}`}>{children}</span>;
}
