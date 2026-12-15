import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDateTime } from "@/lib/format";

export const metadata = { title: "Kardex" };
const TYPE: Record<string, { label: string; tone: "ok" | "danger" | "warn" | "accent" | "neutral" }> = {
  sale: { label: "Venta", tone: "neutral" }, sale_void: { label: "Anulación", tone: "warn" }, return: { label: "Devolución", tone: "warn" },
  purchase: { label: "Compra", tone: "ok" }, adjust_in: { label: "Ajuste +", tone: "accent" }, adjust_out: { label: "Ajuste −", tone: "danger" }, initial: { label: "Inicial", tone: "neutral" },
};

export default async function KardexPage() {
  await requirePage("stock.adjust");
  const rows = await db
    .select({ m: schema.stockMovements, product: schema.products.name, user: schema.users.name })
    .from(schema.stockMovements)
    .innerJoin(schema.products, eq(schema.products.id, schema.stockMovements.productId))
    .leftJoin(schema.users, eq(schema.users.id, schema.stockMovements.userId))
    .orderBy(desc(schema.stockMovements.id))
    .limit(300);
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <PageHeader title="Kardex" subtitle="Cada cambio de stock, con su antes y después. Solo lectura." />
      <Card className="overflow-x-auto">
        <table className="tabular w-full text-sm">
          <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
            <th className="px-5 py-3 font-medium">Fecha</th><th className="min-w-36 px-3 py-3 font-medium">Producto</th><th className="px-3 py-3 font-medium">Tipo</th>
            <th className="px-3 py-3 text-right font-medium">Antes</th><th className="px-3 py-3 text-right font-medium">Cambio</th><th className="px-3 py-3 text-right font-medium">Después</th><th className="px-5 py-3 font-medium">Usuario · detalle</th>
          </tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ m, product, user }) => (
              <tr key={m.id}>
                <td className="whitespace-nowrap px-5 py-2.5 text-ink-2">{formatDateTime(m.createdAt)}</td>
                <td className="px-3 py-2.5">{product}</td>
                <td className="px-3 py-2.5"><Badge tone={TYPE[m.type].tone}>{TYPE[m.type].label}</Badge></td>
                <td className="px-3 py-2.5 text-right text-ink-2">{m.before}</td>
                <td className={`px-3 py-2.5 text-right font-medium ${m.delta > 0 ? "text-ok" : "text-danger"}`}>{m.delta > 0 ? "+" : ""}{m.delta}</td>
                <td className="px-3 py-2.5 text-right">{m.after}</td>
                <td className="min-w-60 px-5 py-2.5 text-ink-2">{user ?? "—"}{m.refType ? ` · ${({ sale: "venta", return: "devolución", purchase: "compra" } as Record<string, string>)[m.refType] ?? m.refType} #${m.refId}` : ""}{m.reason ? ` · ${m.reason}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
