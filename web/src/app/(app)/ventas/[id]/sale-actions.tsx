"use client";
import { uuid } from "@/lib/uuid";
import { useState, useTransition } from "react";
import { Ban, RotateCcw, X } from "lucide-react";
import { returnAction, voidSaleAction } from "@/app/actions";
import { Button, Input, Label } from "@/components/ui";
import { toast } from "@/components/toast";
import { formatMoney } from "@/domain/money";

export function SaleActions({ saleId, canVoid, canReturn, lines, methods, credit = null }: {
  saleId: number; canVoid: boolean; canReturn: boolean;
  lines: { id: number; name: string; pending: number }[]; methods: { id: number; name: string }[];
  /** Venta fiada: la anulación o devolución rebaja el saldo del cliente. */
  credit?: { amount: number; customer: string } | null;
}) {
  const [mode, setMode] = useState<"void" | "return" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [token] = useState(() => uuid());
  const [qty, setQty] = useState<Record<number, number>>({});
  const close = () => { setMode(null); setError(null); };

  return (
    <>
      {canReturn && lines.some((l) => l.pending > 0) && <Button variant="secondary" onClick={() => setMode("return")}><RotateCcw className="size-4" /> Devolución</Button>}
      {canVoid && <Button variant="secondary" className="text-danger" onClick={() => setMode("void")}><Ban className="size-4" /> Anular</Button>}
      {mode && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={close} />
          <form
            role="dialog" aria-modal aria-labelledby="dlg-title"
            className="relative max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[24px] bg-surface p-6 shadow-2xl sm:rounded-[24px]"
            // onSubmit (no action): si el servidor rechaza, lo digitado no se borra
            onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => {
              const reason = String(fd.get("reason") ?? "");
              setError(null);
              const units = Object.values(qty).reduce((a, b) => a + b, 0);
              const method = methods.find((m) => m.id === Number(fd.get("method")))?.name;
              // El error se muestra en el formulario; el aviso cuenta el avance y el resultado
              const r = mode === "void"
                ? await toast.promise(voidSaleAction(saleId, reason), {
                  loading: `Anulando la venta #${saleId}…`, loadingDetail: "Reponiendo stock y ajustando la caja",
                  success: { message: `Venta #${saleId} anulada`, detail: credit ? `Stock repuesto · se rebajó el fiado de ${credit.customer}` : "Stock repuesto · queda en auditoría" }, error: () => null,
                })
                : await toast.promise(returnAction({ token, saleId, reason, refundMethodId: Number(fd.get("method")), items: Object.entries(qty).map(([lineId, quantity]) => ({ lineId: Number(lineId), quantity })) }), {
                  loading: "Registrando devolución…",
                  success: (d) => ({
                    message: `Devolución registrada · ${units} ${units === 1 ? "unidad" : "unidades"}`,
                    detail: d.credit > 0
                      ? `${formatMoney(d.credit)} rebajado del fiado${d.refunded > 0 ? ` · reembolso ${formatMoney(d.refunded)}${method ? ` en ${method}` : ""}` : ""} · stock repuesto`
                      : `Reembolso ${formatMoney(d.total)}${method ? ` en ${method}` : ""} · stock repuesto`,
                  }), error: () => null,
                });
              if (r.ok) close(); else setError(r.message);
            }); }}
          >
            <button type="button" onClick={close} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
            <h2 id="dlg-title" className="text-lg font-semibold">{mode === "void" ? "Anular venta" : "Registrar devolución"}</h2>
            {mode === "void" ? (
              <p className="text-sm text-ink-2">Se repone el stock de todos los productos y, si hubo efectivo, se registra la salida en caja. Queda en auditoría.{credit && <> Lo fiado ({formatMoney(credit.amount)}) se rebaja del saldo de <b className="font-medium text-ink">{credit.customer}</b>; si ya lo había abonado, se le devuelve en efectivo.</>}</p>
            ) : (
              <>
                <ul className="space-y-2">
                  {lines.filter((l) => l.pending > 0).map((l) => (
                    <li key={l.id} className="flex items-center justify-between gap-3 text-sm">
                      <span className="min-w-0 flex-1">{l.name} <span className="text-ink-3">(máx {l.pending})</span></span>
                      <Input type="number" min={0} max={l.pending} value={qty[l.id] ?? 0} onChange={(e) => setQty((q) => ({ ...q, [l.id]: Math.max(0, Math.min(l.pending, Number(e.target.value) || 0)) }))} className="tabular h-9 max-w-20 shrink-0 text-right" aria-label={`Cantidad a devolver de ${l.name}`} />
                    </li>
                  ))}
                </ul>
                {credit && <p className="rounded-xl bg-warn/10 px-3 py-2 text-[13px] text-[#a35a00]">Venta fiada: lo devuelto se rebaja primero de lo que {credit.customer} aún debe de esta venta. Solo el resto se reembolsa con el método elegido.</p>}
                <div><Label htmlFor="method">{credit ? "Reembolsar el resto con" : "Reembolsar con"}</Label>
                  <select id="method" name="method" className="h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm">{methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                </div>
              </>
            )}
            <div><Label htmlFor="reason">Motivo</Label><Input id="reason" name="reason" required minLength={10} maxLength={255} placeholder="Mínimo 10 caracteres" /></div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button size="lg" variant={mode === "void" ? "danger" : "primary"} className="w-full" pending={pending} pendingText={mode === "void" ? "Anulando…" : "Registrando devolución…"}>{mode === "void" ? "Anular venta" : "Registrar devolución"}</Button>
          </form>
        </div>
      )}
    </>
  );
}

