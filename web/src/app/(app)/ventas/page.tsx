import Link from "next/link";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { ChevronRight, Receipt } from "lucide-react";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { can } from "@/domain/permissions";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { formatDateTime, formatMoney } from "@/lib/format";

export const metadata = { title: "Ventas" };

export default async function VentasPage() {
  const user = await requirePage("sale.create");
  const all = can(user.role, "sale.view_all");
  const where: SQL | undefined = all ? undefined : and(eq(schema.sales.userId, user.id));
  const sales = await db
    .select({ s: schema.sales, seller: schema.users.name })
    .from(schema.sales)
    .innerJoin(schema.users, eq(schema.users.id, schema.sales.userId))
    .where(where)
    .orderBy(desc(schema.sales.id))
    .limit(200);
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader title="Ventas" subtitle={all ? "Todas las ventas" : "Tus ventas"} />
      <Card>
        {sales.length === 0 ? <Empty icon={<Receipt className="size-8" />} title="Aún no hay ventas" /> : (
          <ul className="divide-y divide-line">
            {sales.map(({ s, seller }) => (
              <li key={s.id}>
                <Link href={`/ventas/${s.id}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-surface-2 md:gap-4 md:px-5">
                  <div className="tabular w-12 shrink-0 text-sm font-medium text-ink-2 md:w-14">#{s.id}</div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{s.customerName}</div>
                    <div className="truncate text-xs text-ink-2">{formatDateTime(s.createdAt)}{all ? ` · ${seller}` : ""}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`tabular font-semibold ${s.status === "voided" ? "text-ink-3 line-through" : ""}`}>{formatMoney(s.total)}</div>
                    {s.status === "voided" && <Badge tone="danger">Anulada</Badge>}
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-ink-3" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
