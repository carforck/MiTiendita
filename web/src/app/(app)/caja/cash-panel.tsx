"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import clsx from "clsx";
import { MoneyInput } from "@/components/money-input";
import { ArrowDownLeft, ArrowUpRight, EyeOff, FileText, Lock, PiggyBank, ReceiptText, Unlock, Wallet } from "lucide-react";
import { cashMoveAction, openCashAction } from "@/app/actions";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import { toast } from "@/components/toast";
import { toCents } from "@/domain/money";
import { formatMoney, formatTime } from "@/lib/format";
import { CASH_SIGN, JUSTIFY_THRESHOLD, type CashMoveType, type Pocket, type sessionBreakdown } from "@/domain/cash";
import { CloseFlow } from "./close-flow";
import { ExpenseButton, type SupplierOption } from "../gastos/expense-sheet";
import { ExpenseList, type ExpenseItem } from "../gastos/expense-list";

const LABEL: Record<CashMoveType, string> = { opening: "Fondo inicial", sale: "Venta", refund: "Reembolso", void: "Anulación", cash_in: "Entrada", cash_out: "Salida", expense: "Gasto", credit_payment: "Abono de fiado" };

type Breakdown = ReturnType<typeof sessionBreakdown>;
type Move = { id: number; type: CashMoveType; amount: number; pocket: Pocket; expenseKind: "expense" | "supplier_payment" | null; note: string | null; saleId: number | null; at: string };

export function CashPanel({ session, moves, breakdown, expenses, suppliers, canExpense, blind }: {
  session: { id: number; openedAt: string; hasFund: boolean } | null;
  moves: Move[];
  breakdown: Breakdown;
  expenses: ExpenseItem[];
  suppliers: SupplierOption[];
  canExpense: boolean;
  /** Cierre ciego: quien no audita caja no ve el efectivo esperado mientras el turno está abierto. */
  blind: boolean;
}) {
  const [pending, start] = useTransition();
  const [doing, setDoing] = useState<"open" | "move" | null>(null);
  const [closing, setClosing] = useState<{ id: number; hasFund: boolean } | null>(null);
  const [moveKey, setMoveKey] = useState(0); // nuevo formulario (vacío) tras registrar
  const money = (v: string) => formatMoney(toCents(v || "0") ?? 0);

  const openCash = (fd: FormData) => {
    const amount = String(fd.get("amount")), fund = String(fd.get("fund") ?? "");
    setDoing("open");
    start(async () => {
      await toast.promise(openCashAction(amount, fund), {
        loading: "Abriendo caja…",
        success: () => ({ message: "Caja abierta. Ya puedes vender", detail: `Fondo inicial ${money(amount)}${toCents(fund || "0") ? ` · Fondo aparte ${money(fund)}` : ""}` }),
      });
      setDoing(null);
    });
  };
  const cashMove = (fd: FormData) => {
    const type = fd.get("type") as "cash_in" | "cash_out", amount = String(fd.get("amount")), note = String(fd.get("note"));
    setDoing("move");
    start(async () => {
      const r = await toast.promise(cashMoveAction(type, amount, note), {
        loading: type === "cash_in" ? "Registrando entrada de dinero…" : "Registrando salida de dinero…",
        success: () => ({ message: type === "cash_in" ? `Entrada de ${money(amount)} registrada` : `Salida de ${money(amount)} registrada`, detail: note }),
      });
      if (r.ok) setMoveKey((k) => k + 1);
      setDoing(null);
    });
  };
  // El cierre ciego vive fuera del turno: al cerrar, la página se recarga sin turno y la hoja sigue mostrando el resultado
  const flow = closing && <CloseFlow sessionId={closing.id} hasFund={closing.hasFund} onClose={() => setClosing(null)} />;

  if (!session) {
    return (
      <>
      {flow}
      <Card className="mx-auto max-w-md p-6">
        <form onSubmit={(e) => { e.preventDefault(); openCash(new FormData(e.currentTarget)); }} className="space-y-4">
          <div className="flex items-center gap-3"><div className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent"><Unlock className="size-5" /></div><div><div className="font-semibold">Abrir turno</div><div className="text-sm text-ink-2">Cuenta el efectivo con el que empiezas.</div></div></div>
          <div><Label htmlFor="amount">Fondo inicial del cajón</Label><MoneyInput id="amount" name="amount" placeholder="100.000" required autoFocus className="text-lg" /></div>
          <div>
            <Label htmlFor="fund">Fondo aparte para proveedores (opcional)</Label>
            <MoneyInput id="fund" name="fund" placeholder="0" />
            <p className="mt-1 text-xs text-ink-2">Dinero que te dejan separado para pagar proveedores. Se cuenta aparte al cerrar.</p>
          </div>
          <Button size="lg" className="w-full" disabled={pending} pending={doing === "open"} pendingText="Abriendo caja…">Abrir caja</Button>
        </form>
      </Card>
      </>
    );
  }

  const d = breakdown.drawer;
  const f = breakdown.fund;
  return (
    <>
    {flow}
    <div className="space-y-6">
      <div className={clsx("grid gap-4", session.hasFund && "lg:grid-cols-2")}>
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold"><Wallet className="size-4 text-accent" /> Cajón <span className="text-xs font-normal text-ink-2">· desde {formatTime(new Date(session.openedAt))}</span></div>
          <dl className="tabular space-y-1.5 text-sm">
            <Row label="Fondo inicial" value={d.opening} />
            <Row label="Ventas en efectivo" value={d.sales} sign="+" />
            {d.refunds > 0 && <Row label="Devoluciones y anulaciones" value={d.refunds} sign="−" />}
            {d.creditPayments > 0 && <Row label="Abonos de fiado" value={d.creditPayments} sign="+" />}
            {d.cashIn > 0 && <Row label="Entradas" value={d.cashIn} sign="+" />}
            {d.cashOut > 0 && <Row label="Salidas" value={d.cashOut} sign="−" />}
            <Row label="Gastos pagados de la caja" value={d.expenses} sign="−" />
            <Row label="Pagos a proveedores de la caja" value={d.supplierPayments} sign="−" />
          </dl>
          <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
            <span className="text-sm font-medium">Efectivo esperado en cajón</span>
            {blind
              ? <span className="inline-flex items-center gap-1.5 text-sm text-ink-2" data-testid="expected-drawer"><EyeOff className="size-4" /> Se ve al cerrar</span>
              : <span className="tabular text-[24px] font-semibold tracking-tight" data-testid="expected-drawer">{formatMoney(d.expected)}</span>}
          </div>
        </Card>
        {session.hasFund && (
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 font-semibold"><PiggyBank className="size-4 text-[#af52de]" /> Fondo aparte para proveedores</div>
            <dl className="tabular space-y-1.5 text-sm">
              <Row label="Fondo entregado" value={f.opening} />
              <Row label="Pagado del fondo" value={f.paid} sign="−" />
            </dl>
            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
              <span className="text-sm font-medium">Esperado en el fondo</span>
              {blind
                ? <span className="inline-flex items-center gap-1.5 text-sm text-ink-2" data-testid="expected-fund"><EyeOff className="size-4" /> Se ve al cerrar</span>
                : <span className="tabular text-[24px] font-semibold tracking-tight" data-testid="expected-fund">{formatMoney(f.expected)}</span>}
            </div>
            <p className="mt-2 text-xs text-ink-2">Se guarda separado del cajón y se cuenta aparte al cerrar.</p>
          </Card>
        )}
      </div>

      {canExpense && <ExpenseButton tile suppliers={suppliers} cash={{ sessionId: session.id, hasFund: session.hasFund, drawer: d.expected, fund: f.expected }} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-3 font-semibold">Entrada o salida de efectivo</div>
          {/* onSubmit (no action): si el servidor rechaza, lo digitado no se borra */}
          <form key={moveKey} onSubmit={(e) => { e.preventDefault(); cashMove(new FormData(e.currentTarget)); }} className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line py-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent"><input type="radio" name="type" value="cash_in" defaultChecked className="sr-only" /><ArrowDownLeft className="size-4" /> Entrada</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-line py-2 has-checked:border-danger has-checked:bg-danger/10 has-checked:text-danger"><input type="radio" name="type" value="cash_out" className="sr-only" /><ArrowUpRight className="size-4" /> Salida</label>
            </div>
            <MoneyInput name="amount" placeholder="Monto" required aria-label="Monto" />
            <Input name="note" placeholder="Motivo (ej. cambio de billetes, consignación)" required aria-label="Motivo" />
            <p className="text-xs text-ink-2">Para gastos y pagos a proveedores usa «Registrar gasto o pago».</p>
            <Button variant="secondary" className="w-full" disabled={pending} pending={doing === "move"} pendingText="Registrando…">Registrar</Button>
          </form>
        </Card>
        <Card id="cerrar" className="flex scroll-mt-20 flex-col p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold"><Lock className="size-4" /> Cerrar turno (arqueo ciego)</div>
          <ol className="mb-4 space-y-1.5 text-sm text-ink-2">
            <li><b className="font-medium text-ink">1.</b> Cuenta los billetes y monedas del cajón{session.hasFund ? " y el fondo aparte" : ""}. El total se suma solo.</li>
            <li><b className="font-medium text-ink">2.</b> Al confirmar ves si cuadra, sobra o falta. Si la diferencia pasa de {formatMoney(JUSTIFY_THRESHOLD)}, explicas qué pasó.</li>
          </ol>
          <div className="mt-auto grid gap-2 sm:grid-cols-2">
            <Link href={`/caja/turno/${session.id}`} className="flex h-10 items-center justify-center gap-2 rounded-xl bg-surface-2 text-sm font-medium"><FileText className="size-4" /> Reporte X (parcial)</Link>
            <Button variant="danger" onClick={() => setClosing({ id: session.id, hasFund: session.hasFund })} disabled={pending}><Lock className="size-4" /> Contar y cerrar caja</Button>
          </div>
        </Card>
      </div>

      {canExpense && (
        <Card>
          <div className="flex items-center gap-2 border-b border-line px-5 py-3 font-semibold"><ReceiptText className="size-4" /> Gastos y pagos del turno</div>
          {expenses.length ? <ExpenseList items={expenses} showUser={false} /> : <p className="px-5 py-4 text-sm text-ink-2">Aún no hay gastos ni pagos en este turno.</p>}
        </Card>
      )}

      <Card>
        <div className="border-b border-line px-5 py-3 font-semibold">Movimientos del turno</div>
        <ul className="tabular divide-y divide-line text-sm">
          {[...moves].reverse().map((m) => (
            <li key={m.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="w-[4.75rem] shrink-0 whitespace-nowrap text-ink-2">{formatTime(new Date(m.at))}</span>
              <span className="min-w-0 flex-1 break-words">
                {m.type === "expense" ? (m.expenseKind === "supplier_payment" ? "Pago a proveedor" : "Gasto") : LABEL[m.type]}
                {m.saleId ? ` · venta #${m.saleId}` : ""}{m.note ? ` · ${m.note}` : ""}
                {m.pocket === "fund" && <> <Badge tone="accent">Fondo aparte</Badge></>}
              </span>
              <span className={clsx("shrink-0", CASH_SIGN[m.type] > 0 ? "text-ok" : "text-danger")}>{CASH_SIGN[m.type] > 0 ? "+" : "−"}{formatMoney(m.amount)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
    </>
  );
}

function Row({ label, value, sign }: { label: string; value: number; sign?: "+" | "−" }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-2">{label}</dt>
      <dd className={clsx(sign === "−" && value > 0 && "text-danger", sign === "+" && value > 0 && "text-ok")}>{sign && value > 0 ? sign : ""}{formatMoney(value)}</dd>
    </div>
  );
}
