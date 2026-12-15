import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronLeft, EyeOff } from "lucide-react";
import { requirePage } from "@/server/auth";
import { shiftReport } from "@/server/cash";
import { can } from "@/domain/permissions";
import { DENOMINATIONS, differenceLabel } from "@/domain/cash";
import { STORE_NAME } from "@/lib/brand";
import { formatDateTime, formatMoney } from "@/lib/format";
import { Badge } from "@/components/ui";
import { ReportActions } from "./report-actions";

export const metadata = { title: "Corte de caja" };

/**
 * Corte del turno. Abierto → Reporte X (parcial, no cierra nada). Cerrado → Reporte Z (el del cierre, imprimible).
 * Se imprime como ticket de 80 mm (#ticket).
 */
export default async function TurnoReportPage({ params }: PageProps<"/caja/turno/[id]">) {
  const user = await requirePage("cash.operate");
  const r = await shiftReport(user, Number((await params).id));
  if (!r) notFound();
  const isZ = r.kind === "Z";
  // Cierre ciego: mientras el turno siga abierto, el cajero no ve lo esperado (el admin sí)
  const hideExpected = !isZ && !can(user.role, "cash.audit");
  const d = r.drawer;
  const returnsTotal = r.returns.reduce((s, x) => s + x.total, 0);
  const returnsCount = r.returns.reduce((s, x) => s + x.count, 0);
  const now = new Date();

  return (
    <div className="mx-auto max-w-xl p-4 md:p-8">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/caja" className="inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Caja</Link>
        <ReportActions live={!isZ} />
      </div>

      <div id="ticket" className="tabular rounded-[20px] border border-line bg-surface p-5 text-[13px] leading-5 shadow-sm print:rounded-none print:border-0 print:p-0 print:text-[11px] print:text-black print:shadow-none print:**:text-black sm:p-6">
        <header className="text-center">
          <div className="text-[15px] font-semibold">{STORE_NAME}</div>
          <h1 className="mt-0.5 text-lg font-semibold tracking-tight print:text-[13px]">
            {isZ ? "Reporte Z · Cierre de turno" : "Reporte X · Corte parcial"}
          </h1>
          <div className="mt-1 flex items-center justify-center gap-2">
            <span className="text-ink-2">Turno #{r.id}</span>
            <span className="print:hidden">{isZ ? <Badge tone="neutral">Cerrado</Badge> : <Badge tone="accent">Abierto</Badge>}</span>
          </div>
          {!isZ && <p className="mt-1 text-xs text-ink-2">Corte parcial: el turno sigue abierto. No cierra la caja.</p>}
        </header>

        <Section title="Turno">
          <Line label="Abrió" value={`${r.openedBy}`} />
          <Line label="Apertura" value={formatDateTime(new Date(r.openedAt))} />
          {isZ && r.closedAt && <>
            <Line label="Cerró" value={r.closedBy ?? "—"} />
            <Line label="Cierre" value={formatDateTime(new Date(r.closedAt))} />
          </>}
          {!isZ && <Line label="Generado" value={formatDateTime(now)} />}
        </Section>

        <Section title="Ventas por método">
          {r.byMethod.length === 0 && <p className="text-ink-2">Sin ventas en el turno.</p>}
          {r.byMethod.map((m) => <Line key={m.name} label={`${m.name} (${m.count})`} value={formatMoney(m.total)} />)}
          {r.credit.sold.count > 0 && <Line label={`Vendido a fiado (${r.credit.sold.count})`} value={formatMoney(r.credit.sold.total)} />}
          <Line strong label={`Total vendido (${r.sales.count} ${r.sales.count === 1 ? "venta" : "ventas"})`} value={formatMoney(r.sales.total)} />
          {r.credit.sold.count > 0 && <p className="mt-0.5 text-[11px] text-ink-2">Lo fiado es venta, pero no es dinero recibido: no entra a la caja.</p>}
          {r.voided.count > 0 && <Line label={`Ventas anuladas (${r.voided.count})`} value={formatMoney(r.voided.total)} />}
        </Section>

        <Section title="Devoluciones">
          {returnsCount === 0 ? <p className="text-ink-2">Sin devoluciones.</p> : <>
            {r.returns.map((x) => <Line key={x.name} label={`Reembolso ${x.name.toLowerCase()} (${x.count})`} value={formatMoney(x.total)} />)}
            <Line strong label={`Total devuelto (${returnsCount})`} value={formatMoney(returnsTotal)} />
          </>}
        </Section>

        <Section title="Efectivo del cajón">
          <Line label="Fondo inicial" value={formatMoney(d.opening)} />
          <Line label="+ Ventas en efectivo" value={formatMoney(d.sales)} />
          <Line label="− Devoluciones y anulaciones" value={formatMoney(d.refunds)} />
          <Line label="+ Abonos de fiado" value={formatMoney(d.creditPayments)} />
          <Line label="+ Entradas" value={formatMoney(d.cashIn)} />
          <Line label="− Salidas" value={formatMoney(d.cashOut)} />
          <Line label="− Gastos" value={formatMoney(d.expenses)} />
          <Line label="− Pagos a proveedores" value={formatMoney(d.supplierPayments)} />
          {hideExpected
            ? <div className="mt-1 flex items-center justify-between border-t border-dashed border-line pt-1.5 font-semibold"><span>Efectivo esperado</span><span className="inline-flex items-center gap-1 font-normal text-ink-2"><EyeOff className="size-3.5" /> Se ve al cerrar</span></div>
            : <Line strong border label="Efectivo esperado" value={formatMoney(r.expected)} />}        </Section>

        {r.credit.payments.length > 0 && (
          <Section title="Abonos de fiado">
            {r.credit.payments.map((p) => <Line key={p.name} label={`${p.name} (${p.count})${p.cash ? " · al cajón" : ""}`} value={formatMoney(p.total)} />)}
            <Line strong label={`Total abonado (${r.credit.payments.reduce((s, p) => s + p.count, 0)})`} value={formatMoney(r.credit.payments.reduce((s, p) => s + p.total, 0))} />
          </Section>
        )}

        {r.otherExpenses.count > 0 && (
          <Section title="Gastos pagados con otra plata">
            <Line label={`No salieron de la caja (${r.otherExpenses.count})`} value={formatMoney(r.otherExpenses.total)} />
          </Section>
        )}

        {r.fund && (
          <Section title="Fondo aparte para proveedores">
            <Line label="Fondo entregado" value={formatMoney(r.fund.opening)} />
            <Line label="− Pagado del fondo" value={formatMoney(r.fund.paid)} />
            {hideExpected ? null : <Line strong border label="Esperado en el fondo" value={formatMoney(isZ && r.close?.fund?.expected != null ? r.close.fund.expected : r.fund.expected)} />}
          </Section>
        )}

        {isZ && r.close && (
          <>
            <Section title="Conteo del cajón">
              {r.close.detail ? (
                Object.keys(r.close.detail).length === 0 ? <p className="text-ink-2">El cajón quedó vacío.</p> : (
                  <table className="w-full">
                    <tbody>
                      {DENOMINATIONS.filter((x) => r.close!.detail![String(x.value)]).map((x) => {
                        const n = r.close!.detail![String(x.value)];
                        return (
                          <tr key={x.value}>
                            <td className="py-px text-ink-2">{x.kind === "billete" ? "Billete" : "Moneda"} {formatMoney(x.value)}</td>
                            <td className="py-px text-right text-ink-2">× {n}</td>
                            <td className="py-px text-right">{formatMoney(x.value * n)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )
              ) : <p className="text-ink-2">Cierre anterior al conteo por billetes: solo se guardó el total.</p>}
              <Line strong border label="Total contado" value={r.close.counted === null ? "—" : formatMoney(r.close.counted)} />
              <Line label="Efectivo esperado" value={formatMoney(r.expected)} />
              {r.close.difference !== null && <Diff value={r.close.difference} />}
            </Section>

            {r.close.fund && (
              <Section title="Conteo del fondo aparte">
                <Line label="Contado" value={r.close.fund.counted === null ? "—" : formatMoney(r.close.fund.counted)} />
                <Line label="Esperado" value={r.close.fund.expected === null ? "—" : formatMoney(r.close.fund.expected)} />
                {r.close.fund.difference !== null && <Diff value={r.close.fund.difference} />}
              </Section>
            )}

            {(r.close.justification || r.close.notes) && (
              <Section title="Observaciones">
                {r.close.justification && <p><b className="font-medium">Justificación:</b> {r.close.justification}</p>}
                {r.close.notes && <p className="mt-1"><b className="font-medium">Notas:</b> {r.close.notes}</p>}
              </Section>
            )}

            <div className="mt-8 hidden grid-cols-2 gap-6 text-center text-[11px] print:grid">
              <div className="border-t border-black pt-1">Firma cajero</div>
              <div className="border-t border-black pt-1">Firma supervisor</div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4 border-t border-dashed border-line pt-3 print:mt-2 print:pt-2">
      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-2">{title}</h2>
      {children}
    </section>
  );
}

function Line({ label, value, strong, border }: { label: string; value: string; strong?: boolean; border?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-semibold" : ""} ${border ? "mt-1 border-t border-dashed border-line pt-1.5" : ""}`}>
      <span className={strong ? "" : "text-ink-2"}>{label}</span><span className="shrink-0 text-right">{value}</span>
    </div>
  );
}

function Diff({ value }: { value: number }) {
  const tone = value === 0 ? "bg-ok/10 text-ok" : value > 0 ? "bg-warn/12 text-[#a35a00]" : "bg-danger/10 text-danger";
  return <p className={`mt-2 rounded-lg px-2.5 py-1.5 text-center font-semibold print:bg-transparent print:p-0 print:text-black ${tone}`} data-testid="z-difference">Diferencia: {differenceLabel(value, formatMoney)}</p>;
}
