import { BellRing, CircleCheck, HandCoins, Receipt, ShoppingBag, Wallet } from "lucide-react";
import { formatMoney, formatTime } from "@/lib/format";
import type { dashboardRange, todayGlance } from "@/server/reports";
import { ago, HomeBanner, Islands, type Island } from "./home-banner";

type Data = Awaited<ReturnType<typeof dashboardRange>>;
type Glance = Awaited<ReturnType<typeof todayGlance>>;
const first = (s: string) => s.split(" ")[0];

/**
 * Banner del Resumen del admin: foto, saludo y hora, y las islas con lo de hoy (no dependen del período):
 * caja, vendido hoy, fiado por cobrar, pendientes y última venta. La caja abierta y el fiado ya no se repiten
 * en "Para atender" ni en tarjetas aparte.
 */
export function AdminBanner({ name, d, lowCount, today }: { name: string; d: Data; lowCount: number; today: Glance }) {
  const cash = d.openCash;
  const pending = lowCount + d.expenses.pending.count + (d.expenses.cur.supplierRejected ? 1 : 0);
  const pendingParts = [
    lowCount && `${lowCount} stock bajo`,
    d.expenses.pending.count && `${d.expenses.pending.count} ${d.expenses.pending.count === 1 ? "gasto" : "gastos"}`,
    d.expenses.cur.supplierRejected && "pagos rechazados",
  ].filter(Boolean) as string[];
  // Lleva a lo más urgente: los gastos esperan la aprobación del admin; luego el stock bajo
  const pendingHref = d.expenses.pending.count ? "/gastos?f=pendientes" : lowCount ? "/productos" : "/gastos";

  const items: Island[] = [
    cash.length === 0
      ? { href: "/caja", icon: Wallet, color: "#8e8e93", label: "Caja cerrada", value: "Ninguna abierta" }
      : cash.length === 1
        ? { href: "/caja", icon: Wallet, color: "#ff9500", live: true, label: "Caja abierta", value: `${first(cash[0].name)} · desde ${formatTime(cash[0].openedAt)}` }
        : { href: "/caja", icon: Wallet, color: "#ff9500", live: true, label: `${cash.length} cajas abiertas`, value: cash.map((c) => first(c.name)).join(", "),
            title: cash.map((c) => `${c.name} desde ${formatTime(c.openedAt)}`).join(" · ") },
    { href: "/ventas", icon: ShoppingBag, color: "#34c759", label: `Vendido hoy · ${today.count} ${today.count === 1 ? "venta" : "ventas"}`, value: formatMoney(today.net) },
    { href: "/clientes?f=por-cobrar", icon: HandCoins, color: "#ff2d55", label: d.credit.count ? `Fiado · ${d.credit.count} ${d.credit.count === 1 ? "cliente" : "clientes"}` : "Fiado por cobrar",
      value: d.credit.total ? formatMoney(d.credit.total) : "Nadie debe",
      title: `En el período: fiado ${formatMoney(d.credit.sold)} · abonos ${formatMoney(d.credit.paid)}${d.credit.overLimit ? ` · ${d.credit.overLimit} pasaron el cupo` : ""}` },
    pending
      ? { href: pendingHref, icon: BellRing, color: "#af52de", label: "Por atender", value: pendingParts.join(" · ") }
      : { href: "/productos", icon: CircleCheck, color: "#34c759", label: "Por atender", value: "Todo en orden" },
    today.last
      ? { href: "/ventas", icon: Receipt, color: "#007aff", label: `Última venta · ${ago(today.last.at)}`, value: `${formatMoney(today.last.total)} · ${first(today.last.by)}` }
      : { href: "/ventas", icon: Receipt, color: "#007aff", label: "Última venta", value: "Aún no hay ventas" },
  ];

  return (
    <HomeBanner name={name} eyebrow="Resumen" line="Así va la tienda hoy.">
      <Islands items={items} />
    </HomeBanner>
  );
}
