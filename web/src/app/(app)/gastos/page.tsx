import Link from "next/link";
import clsx from "clsx";
import { ReceiptText } from "lucide-react";
import { requirePage } from "@/server/auth";
import { canSeeAll, cashContextOf, expenseCounts, listExpenses, supplierOptions } from "@/server/expenses";
import { EXPENSE_FILTERS, type ExpenseFilter } from "@/domain/expenses";
import { Card, Empty, PageHeader, Stat } from "@/components/ui";
import { formatMoney } from "@/lib/format";
import { ExpenseButton } from "./expense-sheet";
import { ExpenseList } from "./expense-list";

export const metadata = { title: "Gastos" };

export default async function GastosPage({ searchParams }: PageProps<"/gastos">) {
  const user = await requirePage("expense.create");
  const all = canSeeAll(user);
  const f = (await searchParams).f;
  // El admin entra a lo pendiente; el cajero ve todo lo suyo
  const filter: ExpenseFilter = EXPENSE_FILTERS.some((x) => x.id === f) ? (f as ExpenseFilter) : all ? "pendientes" : "todos";
  const status = EXPENSE_FILTERS.find((x) => x.id === filter)!.status;
  const [items, counts, cash, suppliers] = await Promise.all([listExpenses(user, { status }), expenseCounts(user), cashContextOf(user.id), supplierOptions()]);
  const countOf = (id: ExpenseFilter) =>
    id === "pendientes" ? counts.pending.count : id === "aprobados" ? counts.approved.count : id === "rechazados" ? counts.rejected.count : counts.pending.count + counts.approved.count + counts.rejected.count;

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <PageHeader
        title="Gastos y pagos"
        subtitle={all ? "Gastos de la tienda y pagos a proveedores hechos desde el mostrador. Apruébalos o recházalos." : "Tus gastos y pagos a proveedores, y su estado de aprobación."}
        actions={<ExpenseButton cash={cash} suppliers={suppliers} />}
      />
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat label="Pendientes por aprobar" value={counts.pending.count.toLocaleString("es-CO")} hint={formatMoney(counts.pending.total)} />
        <Stat label="Aprobados" value={formatMoney(counts.approved.total)} hint={`${counts.approved.count} registros`} />
        <Stat label="Rechazados — a revisar" value={counts.rejected.count.toLocaleString("es-CO")} hint={formatMoney(counts.rejected.total)} />
      </div>
      <nav aria-label="Filtrar por estado" className="mb-3 grid grid-cols-4 rounded-xl bg-black/[0.05] p-1 text-[13px] sm:inline-grid sm:text-sm">
        {EXPENSE_FILTERS.map((x) => (
          <Link key={x.id} href={`/gastos?f=${x.id}`} scroll={false} aria-current={x.id === filter ? "page" : undefined}
            className={clsx("flex min-w-0 flex-col items-center rounded-[9px] px-1 py-1.5 text-center font-medium leading-tight transition sm:block sm:px-3.5 sm:leading-normal", x.id === filter ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>
            {x.label} <span className="tabular text-ink-3">{countOf(x.id)}</span>
          </Link>
        ))}
      </nav>
      <Card>
        {items.length === 0 ? (
          <Empty icon={<ReceiptText className="size-8" />} title={filter === "pendientes" ? "Nada pendiente por aprobar" : "Sin registros"}>
            {filter === "pendientes" ? "Todo al día." : "Aquí aparecen los gastos y pagos a proveedores registrados desde la caja."}
          </Empty>
        ) : (
          <ExpenseList items={items} canReview={all} showUser={all} />
        )}
      </Card>
    </div>
  );
}
