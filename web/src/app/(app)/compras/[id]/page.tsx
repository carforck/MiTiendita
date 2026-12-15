import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronLeft, Lock } from "lucide-react";
import { requirePage } from "@/server/auth";
import { getPurchase } from "@/server/purchases";
import { Card, PageHeader } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { formatDateTime, formatMoney } from "@/lib/format";

export default async function CompraPage({ params }: PageProps<"/compras/[id]">) {
  await requirePage("purchase.manage");
  const raw = (await params).id;
  const id = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id)) notFound();
  const data = await getPurchase(id);
  if (!data) notFound();
  const { p, supplier, user, lines } = data;
  const units = lines.reduce((s, l) => s + l.quantity, 0);

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <Link href="/compras" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Compras</Link>
      <PageHeader title={`Compra #${p.id}`} subtitle={<>{formatDateTime(p.createdAt)} · registró {user}</>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs font-medium text-ink-2">Proveedor</div>
          <div className="mt-1 font-semibold">{supplier.name}</div>
          <div className="text-xs text-ink-2">{[supplier.company, supplier.phone, supplier.email].filter(Boolean).join(" · ") || "Sin datos de contacto"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-ink-2">Factura o remisión</div>
          <div className="mt-1 font-semibold">{p.invoiceRef}</div>
          <div className="tabular text-xs text-ink-2">{lines.length} producto{lines.length === 1 ? "" : "s"} · {units.toLocaleString("es-CO")} unidades</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-ink-2">Total</div>
          <div className="tabular mt-1 text-[22px] font-semibold tracking-tight">{formatMoney(p.total)}</div>
        </Card>
      </div>

      <Card className="overflow-x-auto">
        {/* Móvil */}
        <ul className="divide-y divide-line md:hidden">
          {lines.map((l) => (
            <li key={l.id} className="flex items-center gap-3 px-4 py-3">
              <IconTile name={l.icon} color={l.color} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{l.name}</div>
                <div className="tabular text-xs text-ink-2">{l.quantity} × {formatMoney(l.unitCost)}<CostChange prev={l.previousCost} now={l.unitCost} /></div>
              </div>
              <div className="tabular text-sm font-semibold">{formatMoney(l.quantity * l.unitCost)}</div>
            </li>
          ))}
        </ul>
        {/* Escritorio */}
        <table className="tabular hidden w-full text-sm md:table">
          <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
            <th className="px-5 py-3 font-medium">Producto</th><th className="px-3 py-3 text-right font-medium">Cantidad</th><th className="px-3 py-3 text-right font-medium">Costo unitario</th>
            <th className="px-3 py-3 font-medium">Costo anterior</th><th className="px-5 py-3 text-right font-medium">Subtotal</th>
          </tr></thead>
          <tbody className="divide-y divide-line">
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="px-5 py-2.5"><div className="flex items-center gap-3"><IconTile name={l.icon} color={l.color} /><div><div className="font-medium">{l.name}</div><div className="text-xs text-ink-2">{l.code} · {l.category}</div></div></div></td>
                <td className="px-3 py-2.5 text-right">{l.quantity.toLocaleString("es-CO")}</td>
                <td className="px-3 py-2.5 text-right">{formatMoney(l.unitCost)}</td>
                <td className="px-3 py-2.5 text-ink-2">{l.previousCost === null ? "—" : l.previousCost === l.unitCost ? "Sin cambio" : <span className="inline-flex items-center gap-1">{formatMoney(l.previousCost)} <ArrowRight className="size-3" aria-label="pasó a" /> {formatMoney(l.unitCost)}</span>}</td>
                <td className="px-5 py-2.5 text-right font-medium">{formatMoney(l.quantity * l.unitCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="tabular flex justify-between border-t border-line px-5 py-4 text-base font-semibold"><span>Total</span><span>{formatMoney(p.total)}</span></div>
      </Card>

      <Card className="mt-4 flex gap-3 border-line bg-surface-2 p-4 text-sm text-ink-2">
        <Lock className="mt-0.5 size-4 shrink-0" />
        <p>Las compras son inmutables: no se editan ni se borran. Si hubo un error de cantidad, corrígelo con un ajuste de stock en <Link href="/productos" className="text-accent">Productos</Link> indicando el motivo; el costo se corrige registrando la siguiente compra.</p>
      </Card>
    </div>
  );
}

function CostChange({ prev, now }: { prev: number | null; now: number }) {
  if (prev === null || prev === now) return null;
  return <span className={now > prev ? "text-danger" : "text-ok"}> · antes {formatMoney(prev)}</span>;
}
