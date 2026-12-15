"use client";
import { useState, useTransition } from "react";
import clsx from "clsx";
import { HandCoins, MessageCircle } from "lucide-react";
import { Button, Label } from "@/components/ui";
import { MoneyInput } from "@/components/money-input";
import { Sheet } from "@/components/sheet";
import { IconTile } from "@/components/icons";
import { toast } from "@/components/toast";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { checkPayment } from "@/domain/credit";
import { creditPaymentAction } from "./actions";

export type AbonoMethod = { id: number; name: string; kind: "cash" | "other"; icon: string; channels: string[] | null; asksReference: boolean };

/** "Registrar abono": monto (nunca más que el saldo) y con qué paga. El efectivo entra al cajón del turno abierto. */
export function CreditPaymentButton({ customerId, customerName, balance, methods, cashOpen }: {
  customerId: number; customerName: string; balance: number; methods: AbonoMethod[]; cashOpen: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={balance <= 0}><HandCoins className="size-4" aria-hidden /> Registrar abono</Button>
      {open && <PaymentSheet customerId={customerId} customerName={customerName} balance={balance} methods={methods} cashOpen={cashOpen} onClose={() => setOpen(false)} />}
    </>
  );
}

function PaymentSheet({ customerId, customerName, balance, methods, cashOpen, onClose }: {
  customerId: number; customerName: string; balance: number; methods: AbonoMethod[]; cashOpen: boolean; onClose: () => void;
}) {
  const first = methods.find((m) => m.kind === "cash" && cashOpen) ?? methods.find((m) => m.kind !== "cash") ?? methods[0];
  const [methodId, setMethodId] = useState<number | undefined>(first?.id);
  const [amount, setAmount] = useState("");
  const [channel, setChannel] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const m = methods.find((x) => x.id === methodId);
  const cents = amount === "" ? 0 : toCents(amount) ?? -1;
  const ch = m?.channels?.length ? (channel && m.channels.includes(channel) ? channel : m.channels[0]) : null;
  const cashBlocked = m?.kind === "cash" && !cashOpen;

  const submit = () => {
    setError(null);
    const chk = checkPayment(balance, cents);
    if (!chk.ok) { setError(chk.message); return; }
    if (!m) { setError("Elige con qué paga."); return; }
    if (cashBlocked) { setError("Abre tu caja para recibir abonos en efectivo."); return; }
    start(async () => {
      const r = await toast.promise(creditPaymentAction({ customerId, amount: cents, methodId: m.id, channel: ch, reference: reference.trim() || null }), {
        loading: "Registrando abono…",
        success: (d) => ({ message: `Abono de ${formatMoney(cents)} registrado`, detail: d.balance > 0 ? `${customerName} queda debiendo ${formatMoney(d.balance)}` : `${customerName} quedó a paz y salvo` }),
        error: () => null,
      });
      if (r.ok) onClose(); else setError(r.message);
    });
  };

  return (
    <Sheet title="Registrar abono" subtitle={<>{customerName} debe <b className="tabular font-semibold text-ink">{formatMoney(balance)}</b></>} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-4">
        <div>
          <Label htmlFor="abono-monto">¿Cuánto abona?</Label>
          <MoneyInput id="abono-monto" value={amount} onValue={(v) => { setAmount(v); setError(null); }} maxCents={balance} placeholder="0" autoFocus className="h-12 text-lg" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setAmount(formatTyping(String(Math.round(balance / 100)), 0))} className="rounded-full border border-line px-3 py-1.5 text-[12px] font-medium text-ink-2 hover:text-ink">Todo ({formatMoney(balance)})</button>
            {balance >= 4_000_00 && (
              <button type="button" onClick={() => setAmount(formatTyping(String(Math.floor(balance / 200)), 0))} className="rounded-full border border-line px-3 py-1.5 text-[12px] font-medium text-ink-2 hover:text-ink">La mitad</button>
            )}
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2" id="abono-metodo">¿Con qué paga?</span>
          <div role="radiogroup" aria-labelledby="abono-metodo" className={clsx("grid gap-2", methods.length <= 2 ? "grid-cols-2" : "grid-cols-3")}>
            {methods.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={methodId === x.id} onClick={() => { setMethodId(x.id); setError(null); }}
                className={clsx("flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-center transition active:scale-[0.98]",
                  methodId === x.id ? "border-accent bg-accent-soft/60 ring-4 ring-accent-soft" : "border-line bg-surface hover:border-ink-3/50")}>
                <IconTile name={x.icon} color={x.kind === "cash" ? "green" : x.icon === "credit-card" ? "indigo" : "teal"} size="sm" />
                <span className="text-[13px] font-semibold leading-tight">{x.name}</span>
              </button>
            ))}
          </div>
          {cashBlocked && <p className="mt-2 rounded-xl bg-warn/10 px-3 py-2 text-[13px] text-[#a35a00]">Para recibir efectivo necesitas tu caja abierta: el abono entra al cajón de tu turno.</p>}
          {m?.kind === "cash" && cashOpen && <p className="mt-2 text-[12.5px] text-ink-2">El efectivo entra al cajón de tu turno y sale en el reporte X como «Abonos de fiado».</p>}
          {m && m.kind !== "cash" && (m.channels?.length || m.asksReference) ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {m.channels?.map((c) => (
                <button key={c} type="button" onClick={() => setChannel(c)} aria-pressed={ch === c}
                  className={clsx("rounded-full border px-3 py-1.5 text-[12px] font-medium transition", ch === c ? "border-ink bg-ink text-white" : "border-line text-ink-2 hover:text-ink")}>{c}</button>
              ))}
              {m.asksReference && (
                <input value={reference} onChange={(e) => setReference(e.target.value.slice(0, 40))} placeholder="Comprobante (opcional)" aria-label={`Referencia de ${m.name}`}
                  className="h-8 min-w-0 flex-1 basis-40 rounded-lg border border-line bg-surface-2 px-2 text-[13px] outline-none focus:border-accent" />
              )}
            </div>
          ) : null}
        </div>

        {cents > 0 && cents <= balance && (
          <p className="tabular rounded-xl bg-surface-2 px-3 py-2 text-sm text-ink-2">Queda debiendo <b className="font-semibold text-ink">{formatMoney(balance - cents)}</b></p>
        )}
        {error && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex gap-2 pb-1">
          <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={onClose}>Cancelar</Button>
          <Button type="submit" size="lg" className="flex-1" pending={pending} pendingText="Registrando…" disabled={cashBlocked}>Registrar abono</Button>
        </div>
      </form>
    </Sheet>
  );
}

/** "Cobrar por WhatsApp": abre wa.me con un mensaje amable y el saldo. Sin celular, explica qué falta. */
export function WhatsAppCollectButton({ href, hasPhone }: { href: string | null; hasPhone: boolean }) {
  if (!href || !hasPhone) {
    return (
      <Button variant="secondary" onClick={() => toast.info("Agrega el celular del cliente", { detail: "Toca «Editar» y escribe su número de WhatsApp." })}>
        <MessageCircle className="size-4" aria-hidden /> Cobrar por WhatsApp
      </Button>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className="inline-flex h-10 select-none items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 text-sm font-medium text-white transition hover:brightness-105 active:scale-[0.98]">
      <MessageCircle className="size-4" aria-hidden /> Cobrar por WhatsApp
    </a>
  );
}
