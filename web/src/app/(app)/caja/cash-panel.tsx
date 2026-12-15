"use client";
import { useState, useTransition } from "react";
import clsx from "clsx";
import { MoneyInput } from "@/components/money-input";
import { ArrowDownLeft, ArrowUpRight, Lock, PiggyBank, ReceiptText, Unlock, Wallet } from "lucide-react";
import { cashMoveAction, closeCashAction, openCashAction } from "@/app/actions";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import { Sheet } from "@/components/sheet";
import { toast } from "@/components/toast";
import { toCents } from "@/domain/money";
import { formatMoney, formatTime } from "@/lib/format";
import { CASH_SIGN, type CashMoveType, type Pocket, type sessionBreakdown } from "@/domain/cash";
import { ExpenseButton, type SupplierOption } from "../gastos/expense-sheet";
import { ExpenseList, type ExpenseItem } from "../gastos/expense-list";

const LABEL: Record<CashMoveType, string> = { opening: "Fondo inicial", sale: "Venta", refund: "Reembolso", void: "Anulación", cash_in: "Entrada", cash_out: "Salida", expense: "Gasto" };

type Breakdown = ReturnType<typeof sessionBreakdown>;
type Move = { id: number; type: CashMoveType; amount: number; pocket: Pocket; expenseKind: "expense" | "supplier_payment" | null; note: string | null; saleId: number | null; at: string };

export function CashPanel({ session, moves, breakdown, expenses, suppliers, canExpense }: {
  session: { id: number; openedAt: string; hasFund: boolean } | null;
  moves: Move[];
  breakdown: Breakdown;
  expenses: ExpenseItem[];
  suppliers: SupplierOption[];
  canExpense: boolean;
}) {
  const [pending, start] = useTransition();
  const [doing, setDoing] = useState<"open" | "move" | "close" | null>(null);
  // Arqueo: paso 1 revisar lo contado contra lo esperado, paso 2 cerrar
  const [review, setReview] = useState<{ counted: string; fundCounted: string; notes: string } | null>(null);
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
  const closeCash = () => {
    if (!review) return;
    const { counted, fundCounted, notes } = review;
    setDoing("close");
    start(async () => {
      const r = await toast.promise(closeCashAction(counted, notes, session?.hasFund ? fundCounted : null), {
        loading: "Cerrando caja…", loadingDetail: "Paso 2 de 2 · Guardando el arqueo",
        success: (x) => {
          const drawer = x.status === "cuadra" ? "Cuadró exacto" : x.status === "sobrante" ? `Sobraron ${formatMoney(Math.abs(x.difference))}` : `Faltaron ${formatMoney(Math.abs(x.difference))}`;
          const fund = x.fund ? ` · Fondo aparte: ${x.fund.status === "cuadra" ? "cuadró" : `${x.fund.status === "sobrante" ? "sobraron" : "faltaron"} ${formatMoney(Math.abs(x.fund.difference))}`}` : "";
          const ok = x.status === "cuadra" && (!x.fund || x.fund.status === "cuadra");
          return { tone: ok ? "success" : "warn", message: `Caja cerrada · ${drawer}`, detail: `Esperado ${formatMoney(x.expected)} · Contado ${formatMoney(x.counted)}${fund}`, duration: 15000 };
        },
      });
      if (r.ok) setReview(null);
      setDoing(null);
    });
  };

  if (!session) {
    return (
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
    );
  }

  const d = breakdown.drawer;
  const f = breakdown.fund;
  return (
    <div className="space-y-6">
      <div className={clsx("grid gap-4", session.hasFund && "lg:grid-cols-2")}>
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold"><Wallet className="size-4 text-accent" /> Cajón <span className="text-xs font-normal text-ink-2">· desde {formatTime(new Date(session.openedAt))}</span></div>
          <dl className="tabular space-y-1.5 text-sm">
            <Row label="Fondo inicial" value={d.opening} />
            <Row label="Ventas en efectivo" value={d.sales} sign="+" />
            {d.refunds > 0 && <Row label="Devoluciones y anulaciones" value={d.refunds} sign="−" />}
            {d.cashIn > 0 && <Row label="Entradas" value={d.cashIn} sign="+" />}
            {d.cashOut > 0 && <Row label="Salidas" value={d.cashOut} sign="−" />}
            <Row label="Gastos pagados de la caja" value={d.expenses} sign="−" />
            <Row label="Pagos a proveedores de la caja" value={d.supplierPayments} sign="−" />
          </dl>
          <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
            <span className="text-sm font-medium">Efectivo esperado en cajón</span>
            <span className="tabular text-[24px] font-semibold tracking-tight" data-testid="expected-drawer">{formatMoney(d.expected)}</span>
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
              <span className="tabular text-[24px] font-semibold tracking-tight" data-testid="expected-fund">{formatMoney(f.expected)}</span>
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
        <Card id="cerrar" className="scroll-mt-20 p-5">
          <div className="mb-3 flex items-center gap-2 font-semibold"><Lock className="size-4" /> Cerrar turno (arqueo)</div>
          <form onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            setReview({ counted: String(fd.get("counted")), fundCounted: String(fd.get("fundCounted") ?? ""), notes: String(fd.get("notes") ?? "") });
          }} className="space-y-3">
            <div><Label htmlFor="counted">Efectivo contado en el cajón</Label><MoneyInput id="counted" name="counted" placeholder="0" required /></div>
            {session.hasFund && <div><Label htmlFor="fundCounted">Efectivo contado en el fondo aparte</Label><MoneyInput id="fundCounted" name="fundCounted" placeholder="0" required /></div>}
            <Input name="notes" placeholder="Observaciones (opcional)" aria-label="Observaciones" />
            <Button variant="danger" className="w-full" disabled={pending}>Revisar y cerrar caja</Button>
          </form>
        </Card>
        {review && <CloseReview session={session} breakdown={breakdown} review={review} pending={doing === "close"} onConfirm={closeCash} onClose={() => !pending && setReview(null)} />}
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

/** Paso 1 de 2 del cierre: muestra si cuadra, sobra o falta antes de cerrar de verdad. */
function CloseReview({ session, breakdown, review, pending, onConfirm, onClose }: {
  session: { hasFund: boolean }; breakdown: Breakdown; review: { counted: string; fundCounted: string; notes: string };
  pending: boolean; onConfirm: () => void; onClose: () => void;
}) {
  const rows = [
    { label: "Cajón", expected: breakdown.drawer.expected, counted: toCents(review.counted || "0") ?? 0 },
    ...(session.hasFund ? [{ label: "Fondo aparte", expected: breakdown.fund.expected, counted: toCents(review.fundCounted || "0") ?? 0 }] : []),
  ];
  return (
    <Sheet title="Cerrar caja" subtitle={pending ? "Paso 2 de 2 · Cerrando…" : "Paso 1 de 2 · Revisa el arqueo"} onClose={onClose}>
      <div className="space-y-3">
        {rows.map((r) => {
          const diff = r.counted - r.expected;
          return (
            <div key={r.label} className="rounded-xl border border-line p-3 text-sm">
              <div className="mb-1.5 font-medium">{r.label}</div>
              <dl className="tabular space-y-1">
                <div className="flex justify-between"><dt className="text-ink-2">Esperado</dt><dd>{formatMoney(r.expected)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-2">Contado</dt><dd>{formatMoney(r.counted)}</dd></div>
              </dl>
              <p className={clsx("mt-2 rounded-lg px-2.5 py-1.5 font-medium", diff === 0 ? "bg-ok/10 text-ok" : "bg-warn/12 text-warn")}>
                {diff === 0 ? "Cuadra exacto" : diff > 0 ? `Sobran ${formatMoney(diff)}` : `Faltan ${formatMoney(-diff)}`}
              </p>
            </div>
          );
        })}
        {rows.some((r) => r.counted !== r.expected) && <p className="text-xs text-ink-2">Si no cuadra, vuelve a contar antes de cerrar. Al cerrar, la diferencia queda registrada en el turno.</p>}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>Volver a contar</Button>
        <Button type="button" variant="danger" onClick={onConfirm} pending={pending} pendingText="Cerrando caja…"><Lock className="size-4" />Cerrar caja</Button>
      </div>
    </Sheet>
  );
}
