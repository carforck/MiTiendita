import Link from "next/link";
import { ChevronRight, Plus, Truck, Users } from "lucide-react";
import { requirePage } from "@/server/auth";
import { listPurchases } from "@/server/purchases";
import { Card, Empty, PageHeader } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { formatDateTime, formatMoney } from "@/lib/format";

export const metadata = { title: "Compras" };

const linkBtn = "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition active:scale-[0.98]";

export default async function ComprasPage() {
  await requirePage("purchase.manage");
  const rows = await listPurchases();
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader
        title="Compras"
        subtitle="Mercancía recibida de proveedores. Cada compra suma stock y actualiza el costo."
        actions={<>
          <Link href="/compras/proveedores" className={`${linkBtn} border border-line bg-surface-2 text-ink hover:bg-line/40`}><Users className="size-4" /> Proveedores</Link>
          <Link href="/compras/nueva" className={`${linkBtn} bg-accent text-white hover:brightness-110`}><Plus className="size-4" /> Nueva compra</Link>
        </>}
      />
      <Card className="overflow-x-auto">
        {rows.length === 0 ? (
          <Empty icon={<Truck className="size-8" />} title="Aún no hay compras">Registra la primera factura de un proveedor.</Empty>
        ) : (
          <>
            {/* Móvil: lista */}
            <ul className="divide-y divide-line lg:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/compras/${r.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2">
                    <IconTile name="package" color="green" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.supplier}</div>
                      <div className="truncate text-xs text-ink-2">#{r.id} · Fact. {r.invoiceRef} · {r.items} producto{r.items === 1 ? "" : "s"}</div>
                      <div className="text-xs text-ink-3">{formatDateTime(r.createdAt)} · {r.user}</div>
                    </div>
                    <div className="tabular text-right text-sm font-semibold">{formatMoney(r.total)}</div>
                    <ChevronRight className="size-4 text-ink-3" />
                  </Link>
                </li>
              ))}
            </ul>
            {/* Escritorio: tabla */}
            <table className="tabular hidden w-full text-sm lg:table">
              <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
                <th className="px-5 py-3 font-medium">N.º</th><th className="px-3 py-3 font-medium">Proveedor</th><th className="px-3 py-3 font-medium">Factura / remisión</th>
                <th className="px-3 py-3 text-right font-medium">Ítems</th><th className="px-3 py-3 text-right font-medium">Total</th><th className="px-3 py-3 font-medium">Registró</th><th className="px-3 py-3 font-medium">Fecha</th><th className="w-10" />
              </tr></thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.id} className="group relative hover:bg-surface-2">
                    <td className="px-5 py-3 text-ink-2"><Link href={`/compras/${r.id}`} className="after:absolute after:inset-0" aria-label={`Ver compra #${r.id} de ${r.supplier}`}>#{r.id}</Link></td>
                    <td className="px-3 py-3"><div className="flex items-center gap-3"><IconTile name="package" color="green" size="sm" /><span className="font-medium">{r.supplier}</span></div></td>
                    <td className="whitespace-nowrap px-3 py-3">{r.invoiceRef}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-ink-2">{r.items} <span className="text-ink-3">({r.units} u.)</span></td>
                    <td className="px-3 py-3 text-right font-semibold">{formatMoney(r.total)}</td>
                    <td className="px-3 py-3 text-ink-2">{r.user}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink-2">{formatDateTime(r.createdAt)}</td>
                    <td className="px-3 py-3"><ChevronRight className="size-4 text-ink-3" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Card>
    </div>
  );
}
