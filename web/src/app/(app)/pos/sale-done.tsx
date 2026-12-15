"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Printer, ReceiptText, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui";
import { formatMoney } from "@/domain/money";
import { Ticket, WhatsAppSend, type ReceiptCustomer, type ReceiptData } from "@/components/receipt";

/**
 * "Venta lista": total y vuelto en grande para entregarlo sin errores, ticket o WhatsApp si se quiere,
 * y "Nueva venta" (Enter) para seguir atendiendo.
 */
export function SaleDone({ r, customer, waDirect, onNew }: { r: ReceiptData; customer: ReceiptCustomer; waDirect: boolean; onNew: () => void }) {
  const [ticket, setTicket] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onNew(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onNew]);
  const print = () => { setTicket(true); requestAnimationFrame(() => requestAnimationFrame(() => window.print())); };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="no-print absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onNew} />
      <div role="dialog" aria-modal aria-labelledby="done-title" className="relative flex max-h-[96dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px] print:shadow-none">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-6">
          <div className="no-print flex flex-col items-center text-center">
            <div className="mb-2 grid size-14 place-items-center rounded-full bg-ok text-white"><Check className="size-7" strokeWidth={3} /></div>
            <h2 id="done-title" className="text-xl font-semibold">Venta lista</h2>
            <p className="text-sm text-ink-2">#{r.saleId} · {r.customer}</p>
            <div className="mt-4 grid w-full grid-cols-2 gap-3">
              <div className="rounded-2xl bg-surface-2 p-3">
                <div className="text-xs text-ink-2">Total</div>
                <div className="tabular text-2xl font-semibold tracking-tight">{formatMoney(r.total)}</div>
              </div>
              <div className="rounded-2xl bg-ok/12 p-3">
                <div className="text-xs font-medium text-[#1f7a35]">{r.change > 0 ? "Vuelto" : "Sin vuelto"}</div>
                <div className="tabular text-[32px] font-bold leading-tight tracking-tight text-ok" data-testid="done-change">{formatMoney(r.change)}</div>
              </div>
            </div>
            <ul className="tabular mt-3 w-full text-left text-[13px] text-ink-2">
              {r.payments.map((p, i) => <li key={i} className="flex justify-between py-0.5"><span className="truncate">{p.name}</span><span>{formatMoney(p.amount)}</span></li>)}
            </ul>
          </div>
          {ticket && <div className="mt-4"><Ticket r={r} /></div>}
        </div>
        <div className="no-print shrink-0 border-t border-line px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => setTicket((t) => !t)}><ReceiptText className="size-4" /> {ticket ? "Ocultar ticket" : "Ver ticket"}</Button>
            <Button variant="secondary" onClick={print}><Printer className="size-4" /> Imprimir</Button>
            <div className="col-span-full"><WhatsAppSend r={r} customer={customer} direct={waDirect} /></div>
            <Button size="lg" onClick={onNew} autoFocus className="col-span-full h-14 rounded-2xl text-base"><ShoppingCart className="size-5" /> Nueva venta</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
