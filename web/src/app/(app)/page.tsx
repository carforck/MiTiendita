import Link from "next/link";
import clsx from "clsx";
import { CalendarRange } from "lucide-react";
import { requirePage } from "@/server/auth";
import { dashboardRange, lowStockCount, RANGES, todayGlance, type Range } from "@/server/reports";
import { MobileDashboard } from "./_inicio/mobile-dashboard";
import { DesktopDashboard } from "./_inicio/desktop-dashboard";
import { BuyerHome, CashierHome } from "./_inicio/role-home";
import { AdminBanner } from "./_inicio/admin-banner";
import { can } from "@/domain/permissions";
import { AssistantButton } from "@/components/assistant";

export const metadata = { title: "Inicio" };
const dayShort = new Intl.DateTimeFormat("es-CO", { weekday: "short", timeZone: "UTC" });
const dayLong = new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const user = await requirePage();
  // Inicio de cada rol: el admin ve el Resumen; el cajero su turno; el comprador lo que falta
  if (!can(user.role, "report.view")) return can(user.role, "sale.create") ? <CashierHome user={user} /> : <BuyerHome user={user} />;
  const r = (await searchParams).r;
  const range: Range = RANGES.some((x) => x.id === r) ? (r as Range) : "7d";
  const own = can(user.role, "sale.view_all") ? null : user.id;
  const [d, lowCount, today] = await Promise.all([dashboardRange(own, range), lowStockCount(), todayGlance(own)]);
  const vs = range === "hoy" ? "vs ayer" : `vs ${d.days} días anteriores`;
  const avg = d.cur.count ? Math.round(d.cur.net / d.cur.count) : 0;
  const prevAvg = d.prev.count ? Math.round(d.prev.net / d.prev.count) : 0;
  const period = range === "hoy" ? dayLong.format(new Date(d.to)) : `${dateFmt.format(new Date(d.from))} – ${dateFmt.format(new Date(d.to))}`;
  const series = d.series.map((s) => range === "hoy" ? { ...s, title: `${s.label.replace("a", " a. m.").replace("p", " p. m.")}` } : {
    ...s, label: range === "7d" ? dayShort.format(new Date(s.key)) : String(Number(s.key.slice(8))), title: dayLong.format(new Date(s.key)),
  });

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      {/* Banner con foto de tienda: saludo, hora y las islas con lo de hoy */}
      <div className="mb-4 md:mb-6"><AdminBanner name={user.name.split(" ")[0]} d={d} lowCount={lowCount} today={today} /></div>

      {/* Ayudante: preguntas al negocio por texto o con el micrófono del teclado */}
      <AssistantButton context="inicio" variant="bar" canExpense={can(user.role, "expense.create")} className="mb-4 md:mb-6" />

      {/* Filtro de período: una sola fila sobre todas las gráficas (en el celular queda fijo al hacer scroll) */}
      <div className="sticky top-[var(--app-top)] z-10 -mx-4 mb-4 flex flex-wrap items-center justify-between gap-3 bg-bg/85 px-4 py-2 backdrop-blur-xl md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <nav aria-label="Período" className="grid w-full grid-cols-4 sm:inline-grid sm:w-auto rounded-xl bg-black/[0.05] p-1 text-sm">
          {RANGES.map((x) => (
            <Link key={x.id} href={x.id === "7d" ? "/" : `/?r=${x.id}`} scroll={false} aria-current={x.id === range ? "page" : undefined}
              className={clsx("rounded-[9px] px-3.5 py-1.5 text-center font-medium transition", x.id === range ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>
              {x.label}
            </Link>
          ))}
        </nav>
        <span className="hidden items-center gap-1.5 text-sm text-ink-2 first-letter:uppercase sm:inline-flex"><CalendarRange className="size-4" /> {period}</span>
      </div>

      <div className="overflow-x-clip md:hidden">
        <MobileDashboard d={d} range={range} series={series} vs={vs} avg={avg} prevAvg={prevAvg} lowCount={lowCount} />
      </div>

      <div className="hidden md:block">
        <DesktopDashboard d={d} range={range} series={series} vs={vs} avg={avg} prevAvg={prevAvg} lowCount={lowCount} period={period} />
      </div>
    </div>
  );
}
