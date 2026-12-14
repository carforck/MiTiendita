"use client";
import { useState, useTransition } from "react";
import { ArrowDownLeft, ArrowUpRight, Lock, Unlock } from "lucide-react";
import { cashMoveAction, closeCashAction, openCashAction } from "@/app/actions";
import { Button, Card, Input, Label, Stat } from "@/components/ui";
import { formatMoney, formatTime } from "@/lib/format";
import { CASH_SIGN, type CashMoveType } from "@/domain/cash";

const LABEL: Record<CashMoveType, string> = { opening: "Fondo inicial", sale: "Venta", refund: "Reembolso", void: "Anulación", cash_in: "Entrada", cash_out: "Salida" };

export function CashPanel({ session, moves, expected }: {
  session: { id: number; openedAt: string; opening: number } | null;
  moves: { id: number; type: CashMoveType; amount: number; note: string | null; saleId: number | null; at: string }[];
  expected: number;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const act = (fn: () => Promise<{ ok: boolean; message?: string }>, ok: string) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) setMsg({ tone: "err", text: (r as { message: string }).message });
      else if (ok) setMsg({ tone: "ok", text: ok });
    });

  if (!session) {
    return (
      <Card className="mx-auto max-w-md p-6">
        <form action={(fd) => act(() => openCashAction(String(fd.get("amount"))), "Caja abierta.")} className="space-y-4">
          <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent"><Unlock className="size-5" /></div><div><div className="font-semibold">Abrir turno</div><div className="text-sm text-ink-2">Cuenta el efectivo con el que empiezas.</div></div></div>
          <div><Label htmlFor="amount">Fondo inicial</Label><Input id="amount" name="amount" inputMode="decimal" placeholder="100.000" required autoFocus className="tabular text-lg" /></div>
          {msg && <p className={msg.tone === "ok" ? "text-sm text-ok" : "text-sm text-danger"}>{msg.text}</p>}
          <Button size="lg" className="w-full" disabled={pending}>Abrir caja</Button>
        </form>
      </Card>
    );
  }

  const sales = moves.filter((m) => m.type === "sale").reduce((s, m) => s + m.amount, 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Fondo inicial" value={formatMoney(session.opening)} hint={`Desde ${formatTime(new Date(session.openedAt))}`} />
        <Stat label="Ventas en efectivo" value={formatMoney(sales)} />
        <Stat label="Efectivo esperado" value={formatMoney(expected)} hint="Lo que debe haber en el cajón" />
      </div>
      {msg && <p role="status" className={msg.tone === "ok" ? "text-sm text-ok" : "text-sm text-danger"}>{msg.text}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 font-semibold">Entrada o salida de efectivo</div>
          <form action={(fd) => act(() => cashMoveAction(fd.get("type") as "cash_in" | "cash_out", String(fd.get("amount")), String(fd.get("note"))), "Movimiento registrado.")} className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line py-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent"><input type="radio" name="type" value="cash_in" defaultChecked className="sr-only" /><ArrowDownLeft className="size-4" /> Entrada</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line py-2 has-checked:border-danger has-checked:bg-danger/10 has-checked:text-danger"><input type="radio" name="type" value="cash_out" className="sr-only" /><ArrowUpRight className="size-4" /> Salida</label>
            </div>
            <Input name="amount" inputMode="decimal" placeholder="Monto" required aria-label="Monto" className="tabular" />
            <Input name="note" placeholder="Motivo (ej. pago a proveedor de pan)" required aria-label="Motivo" />
            <Button variant="secondary" className="w-full" disabled={pending}>Registrar</Button>
          </form>
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold"><Lock className="size-4" /> Cerrar turno (arqueo)</div>
          <form action={(fd) => act(async () => {
            const r = await closeCashAction(String(fd.get("counted")), String(fd.get("notes") ?? ""));
            if (r.ok) setMsg({ tone: "ok", text: `Turno cerrado: ${r.data.status === "cuadra" ? "la caja cuadra" : `${r.data.status} de ${formatMoney(Math.abs(r.data.difference))}`}.` });
            return r.ok ? { ok: true } : r;
          }, "")} className="space-y-3">
            <Input name="counted" inputMode="decimal" placeholder="Efectivo contado" required aria-label="Efectivo contado" className="tabular" />
            <Input name="notes" placeholder="Observaciones (opcional)" aria-label="Observaciones" />
            <Button variant="danger" className="w-full" disabled={pending}>Cerrar caja</Button>
          </form>
        </Card>
      </div>
      <Card>
        <div className="border-b border-line px-5 py-3 font-semibold">Movimientos del turno</div>
        <ul className="tabular divide-y divide-line text-sm">
          {[...moves].reverse().map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="w-14 text-ink-2">{formatTime(new Date(m.at))}</span>
              <span className="flex-1">{LABEL[m.type]}{m.saleId ? ` · venta #${m.saleId}` : ""}{m.note ? ` · ${m.note}` : ""}</span>
              <span className={CASH_SIGN[m.type] > 0 ? "text-ok" : "text-danger"}>{CASH_SIGN[m.type] > 0 ? "+" : "−"}{formatMoney(m.amount)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
