import Link from "next/link";
import { notFound } from "next/navigation";
import { AtSign, CalendarClock, ChevronLeft, ChevronRight, IdCard, Phone, Receipt, Wallet, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import { requirePage } from "@/server/auth";
import { getCustomer } from "@/server/customers";
import { can } from "@/domain/permissions";
import { Badge, Card, Empty } from "@/components/ui";
import { tint } from "@/components/icons";
import { formatDateTime, formatMoney } from "@/lib/format";
import { CustomerAvatar } from "../avatar";
import { EditCustomerButton } from "../buttons";
import { RecordActions } from "@/components/record-actions";

export const metadata = { title: "Cliente" };

const dateFmt = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Bogota" });

export default async function ClientePage({ params }: PageProps<"/clientes/[id]">) {
  const user = await requirePage("sale.create");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const data = await getCustomer(user, id);
  if (!data) notFound();
  const { customer: c, stats, sales } = data;
  const all = can(user.role, "sale.view_all");

  return (
    <div className="mx-auto max-w-4xl p-4 md:p-8">
      <Link href="/clientes" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" aria-hidden /> Clientes</Link>

      <Card className="p-5 md:p-6">
        <div className="flex items-start gap-4 sm:items-center">
          <CustomerAvatar id={c.id} name={c.name} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] md:text-[28px]">{c.name}</h1>
            <p className="mt-0.5 text-sm text-ink-2">Cliente desde {dateFmt.format(c.createdAt)} {!c.active && <Badge>Inactivo</Badge>}</p>
          </div>
          <EditCustomerButton customer={{ id: c.id, name: c.name, docId: c.docId, phone: c.phone, email: c.email }} />
        </div>
        {can(user.role, "sale.view_all") && (
          <div className="mt-4 flex justify-end border-t border-line pt-4">
            <RecordActions entity="customer" id={c.id} name={c.name} active={c.active} after="/clientes" />
          </div>
        )}
        <dl className="mt-5 grid gap-2 border-t border-line pt-4 sm:grid-cols-3">
          <Detail icon={<IdCard className="size-4" />} label="Documento" value={c.docId} />
          <Detail icon={<Phone className="size-4" />} label="Celular" value={c.phone} href={c.phone ? `tel:${c.phone}` : undefined} />
          <Detail icon={<AtSign className="size-4" />} label="Correo" value={c.email} href={c.email ? `mailto:${c.email}` : undefined} />
        </dl>
      </Card>

      <section aria-label="Totales" className="mt-4 grid grid-cols-3 gap-3">
        <Kpi icon={Receipt} color="blue" label="Compras" value={String(stats.purchases)} />
        <Kpi icon={Wallet} color="green" label="Total gastado" value={formatMoney(stats.spent)} hint="neto de devoluciones" />
        <Kpi icon={CalendarClock} color="orange" label="Última compra" value={stats.lastPurchase ? dateFmt.format(stats.lastPurchase) : "—"} />
      </section>

      <Card className="mt-4">
        <div className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-2">
          <h2 className="text-[15px] font-semibold">Historial de compras</h2>
          <span className="text-xs text-ink-2">{all ? "Todas las ventas" : "Solo tus ventas"}</span>
        </div>
        {sales.length === 0 ? (
          <Empty icon={<Receipt className="size-8" />} title="Sin compras todavía">
            {all ? "Cuando cobres una venta a este cliente aparecerá aquí." : "Aquí verás las ventas que le cobres a este cliente."}
          </Empty>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {sales.map((s) => {
              const voided = s.status === "voided";
              return (
                <li key={s.id}>
                  <Link href={`/ventas/${s.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-2">
                    <div className="tabular w-12 shrink-0 text-sm font-medium text-ink-2">#{s.id}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm">{formatDateTime(s.createdAt)}</div>
                      <div className="truncate text-xs text-ink-2">
                        {s.items} {s.items === 1 ? "artículo" : "artículos"}{all ? ` · ${s.seller}` : ""}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className={`tabular font-semibold ${voided ? "text-ink-3 line-through" : ""}`}>{formatMoney(s.total)}</div>
                      {voided && <Badge tone="danger">Anulada</Badge>}
                      {!voided && s.returned > 0 && <Badge tone="warn">−{formatMoney(s.returned)} devuelto</Badge>}
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Detail({ icon, label, value, href }: { icon: React.ReactNode; label: string; value: string | null; href?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl px-1 py-1.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-ink-2 ring-1 ring-line">{icon}</span>
      <div className="min-w-0">
        <dt className="text-xs text-ink-2">{label}</dt>
        <dd className="tabular truncate text-sm font-medium">
          {value ? (href ? <a href={href} className="text-accent hover:underline">{value}</a> : value) : <span className="font-normal text-ink-3">Sin registrar</span>}
        </dd>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, color, label, value, hint }: { icon: LucideIcon; color: string; label: string; value: string; hint?: string }) {
  return (
    <Card className="p-3.5 md:p-5">
      <div className="flex items-center gap-2 text-[12.5px] font-medium leading-tight text-ink-2 md:text-[13px]">
        <span className={clsx("hidden size-7 shrink-0 place-items-center rounded-[8px] sm:grid", tint(color).tile)}><Icon className="size-4" strokeWidth={1.9} aria-hidden /></span>
        {label}
      </div>
      <div className="tabular mt-1.5 text-[16px] font-semibold leading-tight tracking-tight md:text-[24px]">{value}</div>
      {hint && <div className="mt-0.5 hidden text-xs text-ink-2 sm:block">{hint}</div>}
    </Card>
  );
}
