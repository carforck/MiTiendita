import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { ChevronLeft } from "lucide-react";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { can } from "@/domain/permissions";
import { Badge, Card, PageHeader } from "@/components/ui";
import { formatDateTime, formatMoney } from "@/lib/format";
import { SaleActions } from "./sale-actions";
import { ReceiptButton } from "./receipt-button";
import { whatsappEnabled } from "@/server/whatsapp";

export default async function VentaPage({ params }: PageProps<"/ventas/[id]">) {
  const user = await requirePage("sale.create");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [row] = await db
    .select({ s: schema.sales, seller: schema.users.name })
    .from(schema.sales)
    .innerJoin(schema.users, eq(schema.users.id, schema.sales.userId))
    .where(eq(schema.sales.id, id));
  if (!row) notFound();
  // R21: sin view_all solo se ven las ventas propias, también por URL directa
  if (row.s.userId !== user.id && !can(user.role, "sale.view_all")) redirect("/ventas");
  const { s } = row;
  const [lines, payments, returns, methods, buyer] = await Promise.all([
    db.select().from(schema.saleLines).where(eq(schema.saleLines.saleId, id)).orderBy(asc(schema.saleLines.id)),
    db.select({ p: schema.salePayments, name: schema.paymentMethods.name }).from(schema.salePayments).innerJoin(schema.paymentMethods, eq(schema.paymentMethods.id, schema.salePayments.methodId)).where(eq(schema.salePayments.saleId, id)),
    db.select({ r: schema.saleReturns, by: schema.users.name }).from(schema.saleReturns).innerJoin(schema.users, eq(schema.users.id, schema.saleReturns.userId)).where(eq(schema.saleReturns.saleId, id)),
    db.select({ id: schema.paymentMethods.id, name: schema.paymentMethods.name }).from(schema.paymentMethods).where(eq(schema.paymentMethods.active, true)),
    s.customerId ? db.select({ id: schema.customers.id, name: schema.customers.name, phone: schema.customers.phone }).from(schema.customers).where(eq(schema.customers.id, s.customerId)).then((r) => r[0] ?? null) : null,
  ]);
  const showCost = can(user.role, "report.view");
  const returned = returns.reduce((t, r) => t + r.r.total, 0);

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <Link href="/ventas" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Ventas</Link>
      <PageHeader
        title={`Venta #${s.id}`}
        subtitle={<>{formatDateTime(s.createdAt)} · {row.seller} · {s.customerName} {s.creditAmount > 0 && <Badge tone="warn">Fiada</Badge>} {s.status === "voided" && <Badge tone="danger">Anulada</Badge>}</>}
        actions={s.status === "completed" ? (<>
          <ReceiptButton
            customer={buyer}
            waDirect={whatsappEnabled()}
            receipt={{
              saleId: s.id, at: s.createdAt, cashier: row.seller, customer: s.customerName, total: s.total, change: s.change,
              lines: lines.map((l) => ({ name: l.name, quantity: l.quantity, price: l.unitPrice, amount: l.net })),
              payments: [
                ...payments.map(({ p, name }) => ({ name: `${name}${p.channel ? ` · ${p.channel}` : ""}`, amount: p.tendered })),
                ...(s.creditAmount > 0 ? [{ name: "Fiado (queda debiendo)", amount: s.creditAmount }] : []),
              ],
            }}
          />
          {(can(user.role, "sale.void") || can(user.role, "return.create")) && <SaleActions
            saleId={s.id}
            canVoid={can(user.role, "sale.void") && lines.every((l) => l.returnedQty === 0)}
            canReturn={can(user.role, "return.create")}
            lines={lines.map((l) => ({ id: l.id, name: l.name, pending: l.quantity - l.returnedQty }))}
            methods={methods}
            credit={s.creditAmount > 0 ? { amount: s.creditAmount, customer: s.customerName } : null}
          />}
        </>) : undefined}
      />
      {s.status === "voided" && <Card className="mb-4 border-danger/30 bg-danger/5 p-4 text-sm">Anulada el {formatDateTime(s.voidedAt!)}: {s.voidReason}</Card>}
      <Card className="overflow-x-auto">
        <table className="tabular w-full text-sm">
          <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
            <th className="min-w-36 px-5 py-3 font-medium">Producto</th><th className="px-3 py-3 text-right font-medium">Cant.</th><th className="px-3 py-3 text-right font-medium">Precio</th>
            <th className="px-3 py-3 text-right font-medium">Desc.</th><th className="px-3 py-3 text-right font-medium">IVA</th>{showCost && <th className="px-3 py-3 text-right font-medium">Costo</th>}<th className="px-5 py-3 text-right font-medium">Neto</th>
          </tr></thead>
          <tbody className="divide-y divide-line">
            {lines.map((l) => (
              <tr key={l.id}>
                <td className="px-5 py-3">{l.name}{l.returnedQty > 0 && <span className="ml-2"><Badge tone="warn">{l.returnedQty} devuelto{l.returnedQty > 1 ? "s" : ""}</Badge></span>}</td>
                <td className="px-3 py-3 text-right">{l.quantity}</td>
                <td className="px-3 py-3 text-right">{formatMoney(l.unitPrice)}</td>
                <td className="px-3 py-3 text-right text-ink-2">{l.discount ? `−${formatMoney(l.discount)}` : "—"}</td>
                <td className="px-3 py-3 text-right text-ink-2">{l.taxRate ? `${l.taxRate} %` : "—"}</td>
                {showCost && <td className="px-3 py-3 text-right text-ink-2">{formatMoney(l.unitCost * l.quantity)}</td>}
                <td className="px-5 py-3 text-right font-medium">{formatMoney(l.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="tabular space-y-1.5 border-t border-line p-5 text-sm">
          <Row k="Subtotal" v={formatMoney(s.subtotal)} />
          {s.discount > 0 && <Row k="Descuentos" v={`−${formatMoney(s.discount)}`} />}
          <Row k="IVA incluido" v={formatMoney(s.tax)} muted />
          <Row k="Total" v={formatMoney(s.total)} strong />
          {payments.map(({ p, name }) => <Row key={p.id} k={`${name}${p.channel ? ` · ${p.channel}` : ""}${p.reference ? ` (${p.reference})` : ""}`} v={formatMoney(p.tendered)} muted />)}
          {s.creditAmount > 0 && <Row k={`Fiado a ${s.customerName}`} v={formatMoney(s.creditAmount)} muted />}
          {s.change > 0 && <Row k="Vuelto" v={formatMoney(s.change)} muted />}
          {showCost && <Row k="Margen bruto" v={formatMoney(s.total - s.cost)} muted />}
          {returned > 0 && <Row k="Devuelto" v={`−${formatMoney(returned)}`} />}
        </div>
      </Card>
      {returns.length > 0 && (
        <Card className="mt-4 p-5">
          <div className="mb-2 text-sm font-semibold">Devoluciones</div>
          <ul className="space-y-1.5 text-sm">{returns.map(({ r, by }) => <li key={r.id} className="flex justify-between gap-3"><span>#{r.id} · {formatDateTime(r.createdAt)} · {by} · {r.reason}</span><span className="tabular">−{formatMoney(r.total)}{r.creditAmount > 0 ? ` (${formatMoney(r.creditAmount)} rebajado del fiado)` : ""}</span></li>)}</ul>
        </Card>
      )}
    </div>
  );
}

function Row({ k, v, strong, muted }: { k: string; v: string; strong?: boolean; muted?: boolean }) {
  return <div className={`flex justify-between ${strong ? "text-base font-semibold" : ""} ${muted ? "text-ink-2" : ""}`}><span>{k}</span><span>{v}</span></div>;
}
