import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CalendarDays, Percent, Receipt, TrendingUp } from "lucide-react";
import { IconTile, TINT } from "@/components/icons";
import { requirePage } from "@/server/auth";
import { Clock } from "@/components/clock";
import { dashboard } from "@/server/reports";
import { can } from "@/domain/permissions";
import { Badge, Card, PageHeader, Stat } from "@/components/ui";
import { formatMoney, formatTime } from "@/lib/format";

export const metadata = { title: "Resumen" };
const METHOD_COLOR: Record<string, keyof typeof TINT> = { Efectivo: "green", Tarjeta: "indigo", Nequi: "pink", Daviplata: "red", Transferencia: "teal" };

const dayLabel = new Intl.DateTimeFormat("es-CO", { weekday: "short", timeZone: "UTC" });

export default async function Dashboard() {
  const user = await requirePage();
  if (!can(user.role, "report.view")) redirect(can(user.role, "sale.create") ? "/pos" : "/productos");
  const d = await dashboard(can(user.role, "sale.view_all") ? null : user.id);
  const max = Math.max(...d.series.map((s) => s.total), 1);
  const methodTotal = d.byMethod.reduce((s, m) => s + m.total, 0);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader title="Resumen" subtitle={`Hola, ${user.name.split(" ")[0]}. Así va la tienda hoy.`} actions={<Clock variant="hero" />} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ventas netas hoy" value={formatMoney(d.today.net)} hint={d.today.returns ? `Incluye −${formatMoney(d.today.returns)} en devoluciones` : "Sin devoluciones"} icon={<Tile c="green"><TrendingUp className="size-4" /></Tile>} />
        <Stat icon={<Tile c="indigo"><Percent className="size-4" /></Tile>} label="Margen bruto hoy" value={formatMoney(d.today.margin)} hint={d.today.net ? `${Math.round((d.today.margin / d.today.net) * 100)} % sobre ventas` : "—"} />
        <Stat label="Transacciones hoy" value={d.today.count} hint={d.today.count ? `Ticket promedio ${formatMoney(Math.round(d.today.net / d.today.count))}` : "—"} icon={<Tile c="blue"><Receipt className="size-4" /></Tile>} />
        <Stat icon={<Tile c="orange"><CalendarDays className="size-4" /></Tile>} label="Ventas netas del mes" value={formatMoney(d.month)} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 text-sm font-semibold">Últimos 7 días</div>
          <div className="flex h-44 items-end gap-3" role="img" aria-label="Ventas netas por día de los últimos 7 días">
            {d.series.map((s) => (
              <div key={s.day} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                <div className="pointer-events-none absolute -top-1 z-10 hidden -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-xs text-bg group-hover:block tabular">{formatMoney(s.total)}</div>
                <div className="w-full max-w-10 rounded-t-[4px] bg-accent transition group-hover:brightness-110" style={{ height: `${Math.max((Math.max(s.total, 0) / max) * 100, s.total > 0 ? 2 : 0)}%` }} />
                <div className="mt-2 text-xs capitalize text-ink-2">{dayLabel.format(new Date(s.day))}</div>
              </div>
            ))}
          </div>
          <ul className="sr-only">{d.series.map((s) => <li key={s.day}>{s.day}: {formatMoney(s.total)}</li>)}</ul>
        </Card>
        <Card className="p-5">
          <div className="mb-4 text-sm font-semibold">Cobrado hoy por método</div>
          <ul className="space-y-3">
            {d.byMethod.map((m) => (
              <li key={m.name}>
                <div className="flex justify-between text-sm"><span>{m.name}</span><span className="tabular font-medium">{formatMoney(m.total)}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line/60"><div className={`h-full rounded-full ${TINT[METHOD_COLOR[m.name] ?? "blue"].solid}`} style={{ width: `${methodTotal ? (m.total / methodTotal) * 100 : 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <div className="mb-3 text-sm font-semibold">Más vendidos (30 días)</div>
          {d.top.length === 0 ? <p className="text-sm text-ink-2">Aún no hay ventas.</p> : (
            <ol className="tabular space-y-2.5 text-sm">
              {d.top.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3"><span className="w-3 text-ink-3">{i + 1}</span><IconTile name={t.icon} color={t.color} size="sm" image={t.image} /><span className="flex-1 truncate">{t.name}</span><span className="text-ink-2">{t.qty} u</span><span className="w-24 text-right font-medium">{formatMoney(t.total)}</span></li>
              ))}
            </ol>
          )}
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold"><span>Stock bajo</span><Link href="/productos" className="text-xs font-normal text-accent">Ver todo</Link></div>
          <ul className="space-y-2.5 text-sm">
            {d.lowStock.map((p) => (
              <li key={p.id} className="flex items-center gap-3"><IconTile name={p.icon} color={p.color} size="sm" image={p.image} /><span className="flex-1 truncate">{p.name}</span>{p.stock === 0 ? <Badge tone="danger">Agotado</Badge> : <Badge tone="warn">{p.stock} / mín {p.minStock}</Badge>}</li>
            ))}
            {d.lowStock.length === 0 && <li className="text-ink-2">Todo en orden.</li>}
          </ul>
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between text-sm font-semibold"><span>Cajas abiertas</span><Link href="/caja" className="text-xs font-normal text-accent">Turnos</Link></div>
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

function Tile({ c, children }: { c: keyof typeof TINT; children: React.ReactNode }) {
  return <span className={`grid size-7 place-items-center rounded-[8px] text-white ${TINT[c].solid}`}>{children}</span>;
}
