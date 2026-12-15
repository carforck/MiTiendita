import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { AtSign, CalendarClock, ChevronLeft, ChevronRight, HandCoins, IdCard, Phone, Receipt, Wallet, type LucideIcon } from "lucide-react";
import clsx from "clsx";
import { db, schema } from "@/db";
import { requirePage, type SessionUser } from "@/server/auth";
import { getCustomer } from "@/server/customers";
import { creditAccount } from "@/server/credit";
import { openSessionOf } from "@/server/cash";
import { availableCredit, collectMessage, CREDIT_MOVE_LABEL, CREDIT_SIGN, waLink } from "@/domain/credit";
import { STORE_NAME, waNumber } from "@/lib/brand";
import { can } from "@/domain/permissions";
import { Badge, Card, Empty } from "@/components/ui";
import { tint } from "@/components/icons";
import { formatDateTime, formatMoney } from "@/lib/format";
import { CustomerAvatar } from "../avatar";
import { EditCustomerButton } from "../buttons";
import { CreditPaymentButton, WhatsAppCollectButton } from "../credit-actions";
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
          <EditCustomerButton
            canManageCredit={can(user.role, "credit.manage")}
            customer={{ id: c.id, name: c.name, docId: c.docId, phone: c.phone, email: c.email, credit: { enabled: c.creditEnabled, limit: c.creditLimit, balance: c.creditBalance } }}
          />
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

      <CreditSection user={user} customer={c} />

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

type CustomerRow = NonNullable<Awaited<ReturnType<typeof getCustomer>>>["customer"];

/** Fiado del cliente: saldo, cupo, abonos, cobro por WhatsApp y el libro de movimientos. */
async function CreditSection({ user, customer: c }: { user: SessionUser; customer: CustomerRow }) {
  const [moves, methods, session] = await Promise.all([
    creditAccount(c.id),
    can(user.role, "credit.collect")
      ? db.select().from(schema.paymentMethods).where(eq(schema.paymentMethods.active, true)).orderBy(asc(schema.paymentMethods.id))
      : Promise.resolve([]),
    openSessionOf(user.id),
  ]);
  const manage = can(user.role, "credit.manage");
  // Sin fiado activo ni historial: al cajero no se le muestra nada; al admin, cómo activarlo
  if (!c.creditEnabled && c.creditBalance === 0 && moves.length === 0) {
    if (!manage) return null;
    return (
      <Card className="mt-4 flex items-center gap-3 p-4 text-sm">
        <span className={clsx("grid size-9 shrink-0 place-items-center rounded-[10px]", tint("pink").tile)}><HandCoins className="size-[18px]" aria-hidden /></span>
        <p className="min-w-0 flex-1 text-ink-2"><b className="font-medium text-ink">Sin fiado.</b> Si es de confianza, toca «Editar», activa «Puede fiar» y ponle un cupo.</p>
      </Card>
    );
  }
  const available = availableCredit({ enabled: c.creditEnabled, limit: c.creditLimit, balance: c.creditBalance });
  const used = c.creditLimit > 0 ? Math.min(1, c.creditBalance / c.creditLimit) : c.creditBalance > 0 ? 1 : 0;
  const wa = c.phone && c.creditBalance > 0 ? waLink(waNumber(c.phone), collectMessage(c.name, STORE_NAME, c.creditBalance)) : null;
  return (
    <Card className="mt-4" aria-labelledby="fiado-title">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div>
          <h2 id="fiado-title" className="flex items-center gap-2 text-[15px] font-semibold">
            <HandCoins className="size-4 text-[#d30f45]" aria-hidden /> Fiado
            {c.creditEnabled ? <Badge tone="ok">Puede fiar</Badge> : <Badge>Fiado desactivado</Badge>}
          </h2>
          <p className="mt-0.5 text-xs text-ink-2">{c.creditEnabled ? "Cupo máximo que puede deber" : "No se le puede fiar más; los abonos sí se reciben."}{manage ? " · se cambia en «Editar»" : ""}</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 px-5 pt-3">
        <div><div className="text-xs text-ink-2">Debe</div><div className={clsx("tabular text-[20px] font-semibold leading-tight tracking-tight md:text-[26px]", c.creditBalance > 0 && "text-[#d30f45]")} data-testid="credit-balance">{formatMoney(c.creditBalance)}</div></div>
        <div><div className="text-xs text-ink-2">Cupo</div><div className="tabular text-[16px] font-semibold leading-tight md:text-[20px]">{c.creditEnabled ? formatMoney(c.creditLimit) : "—"}</div></div>
        <div><div className="text-xs text-ink-2">Disponible</div><div className="tabular text-[16px] font-semibold leading-tight text-ok md:text-[20px]">{c.creditEnabled ? formatMoney(available) : "—"}</div></div>
      </div>
      {c.creditEnabled && (
        <div className="mx-5 mt-3 h-2 overflow-hidden rounded-full bg-surface-2" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used * 100)} aria-label="Cupo usado">
          <div className={clsx("h-full rounded-full", used >= 1 ? "bg-danger" : used >= 0.8 ? "bg-warn" : "bg-ok")} style={{ width: `${Math.round(used * 100)}%` }} />
        </div>
      )}
      {can(user.role, "credit.collect") && c.creditBalance > 0 && (
        <div className="flex flex-wrap gap-2 px-5 pt-4">
          <CreditPaymentButton customerId={c.id} customerName={c.name} balance={c.creditBalance} cashOpen={!!session}
            methods={methods.map((m) => ({ id: m.id, name: m.name, kind: m.kind, icon: m.icon, channels: m.channels, asksReference: m.asksReference }))} />
          <WhatsAppCollectButton href={wa} hasPhone={!!c.phone} />
        </div>
      )}
      <div className="mt-4 border-t border-line">
        <div className="px-5 pt-3 pb-1 text-[13px] font-semibold">Movimientos</div>
        {moves.length === 0 ? (
          <p className="px-5 pb-4 text-sm text-ink-2">Aún no hay ventas fiadas ni abonos.</p>
        ) : (
          <ul className="divide-y divide-line">
            {moves.map((m) => {
              const sign = CREDIT_SIGN[m.type];
              const what = m.type === "payment"
                ? `Abono · ${m.method ?? ""}${m.channel ? ` · ${m.channel}` : ""}`
                : `${CREDIT_MOVE_LABEL[m.type]}${m.saleId ? ` #${m.saleId}` : ""}`;
              const body = (
                <>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{what}</div>
                    <div className="truncate text-xs text-ink-2">{formatDateTime(m.createdAt)} · {m.by}{m.reference ? ` · ${m.reference}` : ""}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={clsx("tabular text-sm font-semibold", sign > 0 ? "text-[#d30f45]" : "text-ok")}>{sign > 0 ? "+" : "−"}{formatMoney(m.amount)}</div>
                    <div className="tabular text-xs text-ink-2">Saldo {formatMoney(m.balanceAfter)}</div>
                  </div>
                </>
              );
              return (
                <li key={m.id}>
                  {m.saleId ? (
                    <Link href={`/ventas/${m.saleId}`} className="flex items-center gap-3 px-5 py-2.5 transition hover:bg-surface-2">{body}<ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden /></Link>
                  ) : (
                    <div className="flex items-center gap-3 px-5 py-2.5">{body}<span className="size-4 shrink-0" aria-hidden /></div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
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
