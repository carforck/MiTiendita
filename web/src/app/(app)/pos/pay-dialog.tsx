"use client";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Check, ChevronDown, Copy, Delete, Maximize2, X } from "lucide-react";
import { Keypad } from "@/components/keypad";
import { Button } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { MoneyInput } from "@/components/money-input";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { addBill, COP_BILLS, fillExact, roomFor, tenderSummary, type Tender } from "@/domain/tender";
import { availableCredit, checkCredit, creditErrorMessage } from "@/domain/credit";
import { toast } from "@/components/toast";

export type PayMethod = {
  id: number; name: string; kind: "cash" | "other"; icon: string; channels: string[] | null; asksReference: boolean;
  qrUrl: string | null; payKey: string | null; payHolder: string | null;
};
type Tile = Omit<PayMethod, "kind"> & { kind: PayMethod["kind"] | "credit" };
export type PaymentOut = { methodId: number; amount: number; channel?: string | null; reference?: string | null };
/** Cliente elegido en el carrito, con su fiado (para la opción «Fiado» del cobro). */
export type CreditCustomer = { name: string; enabled: boolean; limit: number; balance: number } | null;

/** El fiado va en el cobro como un "método" más (id negativo, solo en el navegador); al servidor llega aparte. */
const CREDIT_ID = -1;
const CREDIT_TILE: Tile = { id: CREDIT_ID, name: "Fiado", kind: "credit", icon: "hand-coins", channels: null, asksReference: false, qrUrl: null, payKey: null, payHolder: null };
const CREDIT_TOAST = -104;

const methodColor = (m: Tile) => (m.kind === "credit" ? "pink" : m.kind === "cash" ? "green" : m.icon === "credit-card" ? "indigo" : m.icon === "smartphone" ? "pink" : "teal");
const hasTransferData = (m: PayMethod) => !!(m.qrUrl || m.payKey || m.payHolder);
const MISSING_TOAST = -103;
const billLabel = (c: number) => formatTyping(String(c / 100), 0);

/** Alto y posición del área visible: con el teclado del celular abierto, el cobro se encoge y "Confirmar" sigue a la vista. */
function useVisualViewport() {
  const [box, setBox] = useState<{ h: number; top: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const f = () => setBox({ h: vv.height, top: vv.offsetTop });
    f();
    vv.addEventListener("resize", f);
    vv.addEventListener("scroll", f);
    return () => { vv.removeEventListener("resize", f); vv.removeEventListener("scroll", f); };
  }, []);
  return box;
}

export function PayDialog({ total, methods: payMethods, canDiscount, canCredit = false, customer = null, tablet, onClose, onPay, initialCash }: {
  total: number; methods: PayMethod[]; canDiscount: boolean; tablet: boolean; onClose: () => void;
  /** Permiso `credit.sell`: muestra la opción «Fiado». */
  canCredit?: boolean;
  customer?: CreditCustomer;
  onPay: (payments: PaymentOut[], orderDiscount: number, credit: number, adminPin?: string) => Promise<string | null>;
  /** Efectivo prellenado (p. ej. el Ayudante: «cóbrale con 20 mil» o «cobra exacto»). Se confirma igual con un toque. */
  initialCash?: number | "exact" | null;
}) {
  const methods: Tile[] = canCredit ? [...payMethods, CREDIT_TILE] : payMethods;
  const cashId = methods.find((m) => m.kind === "cash")?.id ?? methods[0]?.id;
  const [tender, setTender] = useState<Tender>(() => {
    const c = initialCash === "exact" ? total : initialCash;
    return c && c > 0 && cashId !== undefined && methods.some((m) => m.id === cashId && m.kind === "cash") ? { [cashId]: c } : {};
  });
  const [adminPin, setAdminPin] = useState("");
  const [discount, setDiscount] = useState("");
  const [showDiscount, setShowDiscount] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [active, setActive] = useState<number>(cashId);
  const [details, setDetails] = useState<Record<number, { channel: string | null; reference: string }>>({});
  const [qrFull, setQrFull] = useState(false);
  const [keypadOpen, setKeypadOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const vv = useVisualViewport();

  const byId = new Map(methods.map((m) => [m.id, m]));
  const am = byId.get(active) ?? methods[0];
  const isCash = (id: number) => byId.get(id)?.kind === "cash";
  const detail = (m: Tile) => details[m.id] ?? { channel: m.channels?.[0] ?? null, reference: "" };
  const setDetail = (m: Tile, d: Partial<{ channel: string | null; reference: string }>) => setDetails((x) => ({ ...x, [m.id]: { ...detail(m), ...d } }));
  const disc = canDiscount ? toCents(discount || "0") ?? 0 : 0;
  const due = Math.max(total - disc, 0);
  const summary = tenderSummary(tender, due, isCash);
  const { paid, missing, change, overNonCash } = summary;
  // Fiado: lo que queda debiendo el cliente (no es dinero recibido) y si cabe en su cupo
  const credit = tender[CREDIT_ID] ?? 0;
  const terms = customer ? { enabled: customer.enabled, limit: customer.limit, balance: customer.balance } : null;
  const available = terms ? availableCredit(terms) : 0;
  const creditCheck = credit > 0 ? checkCredit(terms, credit) : null;
  const creditError = creditCheck && !creditCheck.ok ? creditErrorMessage(creditCheck.error, customer?.name) : null;
  // Pasar el cupo solo con el PIN de un administrador
  const overLimit = !!creditCheck && !creditCheck.ok && creditCheck.error.code === "credit_limit";
  const pinOk = /^\d{4,6}$/.test(adminPin);
  const ready = summary.ready && (!creditError || (overLimit && pinOk));
  const received = paid - credit;

  const setAmount = (id: number, cents: number | null) => {
    setError(null);
    setTender((t) => {
      const next = { ...t };
      if (!cents) delete next[id]; else next[id] = cents;
      return next;
    });
  };
  /** Al editar en medio del número el caret no salta al final cuando se reacomodan los puntos de miles (Safari/iOS). */
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (caret.current !== null && el && document.activeElement === el) { const c = Math.min(caret.current, el.value.length); el.setSelectionRange(c, c); }
    caret.current = null;
  });
  const typed = (id: number, v: string, at = v.length) => {
    const next = formatTyping(v, 0);
    let digits = [...v.slice(0, at)].filter((c) => /\d/.test(c)).length, pos = 0;
    while (pos < next.length && digits > 0) { if (/\d/.test(next[pos])) digits--; pos++; }
    caret.current = pos;
    setAmount(id, toCents(next));
  };
  const shown = (id: number) => (tender[id] ? formatTyping(String(Math.round(tender[id] / 100)), 0) : "");

  /** Elegir método: datáfono/transferencia sin monto toman de una vez lo que falta (casi siempre se paga exacto). */
  const choose = (m: Tile) => {
    if (m.kind === "credit") {
      // Fiado: exige cliente con fiado activo; toma lo que falta hasta donde alcance el cupo
      const why = !customer ? "Para fiar, elige primero el cliente en el carrito." : !customer.enabled ? creditErrorMessage({ code: "credit_disabled" }, customer.name) : null;
      if (why) { setError(why); toast.warn(!customer ? "Elige el cliente" : "No se puede fiar", { id: CREDIT_TOAST, detail: why }); return; }
      setActive(m.id);
      setError(null);
      if (available <= 0) toast.info("Cupo copado", { id: CREDIT_TOAST, detail: `${customer!.name} ya copó su cupo: para fiarle más se necesita el PIN del administrador.` });
      if (!tender[m.id]) setTender((t) => { const room = available > 0 ? Math.min(roomFor(t, m.id, due), available) : roomFor(t, m.id, due); return room > 0 ? { ...t, [m.id]: room } : t; });
      if (!tablet) inputRef.current?.focus();
      return;
    }
    setActive(m.id);
    setError(null);
    if (m.kind !== "cash" && !tender[m.id]) setTender((t) => fillExact(t, m.id, due));
    if (!tablet) inputRef.current?.focus();
  };
  const focusMethod = (i: number) => choose(methods[(i + methods.length) % methods.length]);
  const bill = (c: number) => { setError(null); setTender((t) => addBill(t, active, c, { cash: am.kind === "cash", due })); };
  const exact = () => {
    setError(null);
    if (am.kind === "credit") { setTender((t) => { const room = available > 0 ? Math.min(roomFor(t, CREDIT_ID, due), available) : roomFor(t, CREDIT_ID, due); return room > (t[CREDIT_ID] ?? 0) ? { ...t, [CREDIT_ID]: room } : t; }); return; }
    setTender((t) => fillExact(t, active, due));
  };

  function warnMissing() {
    if (creditError && summary.ready) {
      const msg = overLimit ? `${creditError} Para fiarle igual, el administrador escribe su PIN.` : creditError;
      setError(msg); toast.warn(overLimit ? "Falta autorización" : "Revisa el fiado", { id: CREDIT_TOAST, detail: msg }); return;
    }
    const msg = overNonCash
      ? "Datáfono y transferencia no pueden pasar del total: el vuelto solo sale del efectivo."
      : `Falta ${formatMoney(missing)} para completar el pago.`;
    setError(msg);
    toast.warn(overNonCash ? "Revisa los montos" : `Falta ${formatMoney(missing)}`, { id: MISSING_TOAST, detail: overNonCash ? msg : "Agrega billetes, toca «Exacto» o completa con otro método." });
  }

  function submit() {
    if (!ready) return warnMissing();
    if (pending) return;
    start(async () => {
      setError(null);
      const payments = Object.entries(tender).filter(([id, v]) => v > 0 && Number(id) !== CREDIT_ID).map(([id, v]) => {
        const m = byId.get(Number(id))!;
        const d = detail(m);
        return { methodId: m.id, amount: v, channel: d.channel, reference: d.reference.trim() || null };
      });
      const err = await onPay(payments, disc, credit, overLimit ? adminPin : undefined);
      if (err) setAdminPin("");
      if (err) setError(err);
    });
  }

  // El aviso de "Falta…" sobra en cuanto el pago cuadra (o al cerrar el cobro)
  useEffect(() => { if (ready) toast.dismiss(MISSING_TOAST); }, [ready]);
  useEffect(() => () => { toast.dismiss(MISSING_TOAST); toast.dismiss(CREDIT_TOAST); }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "F9") { e.preventDefault(); submit(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const transfer = am && am.kind === "other" && hasTransferData(am as PayMethod) ? (am as PayMethod) : null;
  const amountForActive = tender[active] ?? roomFor(tender, active, due);

  const methodsGrid = (
    <div className={clsx("grid gap-2", methods.length <= 2 || (methods.length === 4 && tablet) ? "grid-cols-2" : methods.length === 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")} role="radiogroup" aria-label="Método de pago">
      {methods.map((m, i) => (
        <button
          key={m.id} type="button" role="radio" aria-checked={active === m.id} onClick={() => choose(m)}
          title={`Alt+${i + 1}`}
          className={clsx(
            "relative flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 text-center transition active:scale-[0.98]",
            tablet ? "min-h-24 py-3" : "min-h-[84px] py-2.5",
            active === m.id ? "border-accent bg-accent-soft/60 ring-4 ring-accent-soft" : tender[m.id] ? "border-accent/50 bg-accent-soft/30" : "border-line bg-surface hover:border-ink-3/50",
          )}
        >
          <IconTile name={m.icon} color={methodColor(m)} size="sm" />
          <span className={clsx("font-semibold leading-tight", tablet ? "text-[15px]" : "text-[13px]")}>{m.name}</span>
          <span className={clsx("tabular text-[12px] leading-none", tender[m.id] ? "font-semibold text-ink" : "text-ink-3")}>{tender[m.id] ? formatMoney(tender[m.id]) : "—"}</span>
          {!tablet && i < 9 && <kbd className="kbd absolute left-1.5 top-1.5 hidden !min-w-0 !px-1 !text-[9px] opacity-60 md:inline-block">{i + 1}</kbd>}
        </button>
      ))}
    </div>
  );

  const amountField = (
    <div>
      <div className="flex items-center gap-2">
        <label htmlFor="pay-amount" className="shrink-0 text-[13px] font-medium text-ink-2">{am.kind === "cash" ? "Recibido en" : am.kind === "credit" ? "Queda fiado a" : "Monto en"} <span className="text-ink">{am.kind === "credit" ? customer?.name : am.name}</span></label>
        <div className="ml-auto flex items-center gap-1">
          {tender[active] ? <button type="button" onClick={() => { setAmount(active, null); if (!tablet) inputRef.current?.focus(); }} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] text-ink-2 hover:bg-surface-2 hover:text-ink"><Delete className="size-3.5" /> Borrar</button> : null}
        </div>
      </div>
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-xl text-ink-3">$</span>
        <input
          id="pay-amount" ref={inputRef} placeholder="0" value={shown(active)} onChange={(e) => typed(active, e.target.value, e.target.selectionStart ?? e.target.value.length)}
          className={clsx("tabular w-full rounded-2xl border border-line bg-surface-2 pl-9 pr-4 text-right font-semibold outline-none transition focus:border-accent focus:bg-surface focus:ring-4 focus:ring-accent-soft", tablet ? "h-16 text-[28px]" : "h-14 text-[24px]")}
          aria-label={am.kind === "credit" ? "Monto fiado" : `Monto en ${am.name}`} autoComplete="off" autoFocus={!tablet}
          inputMode={tablet ? "none" : "numeric"} enterKeyHint="done"
          onKeyDown={(e) => {
            const i = methods.findIndex((m) => m.id === active);
            if (e.key === "ArrowDown" || (e.key === "ArrowRight" && e.altKey)) { e.preventDefault(); focusMethod(i + 1); }
            if (e.key === "ArrowUp" || (e.key === "ArrowLeft" && e.altKey)) { e.preventDefault(); focusMethod(i - 1); }
            if (e.altKey && /^[1-9]$/.test(e.key)) { e.preventDefault(); const m = methods[Number(e.key) - 1]; if (m) choose(m); }
            if (e.key === "Enter") {
              e.preventDefault();
              // Campo vacío: completa lo que falta con este método. Si ya cuadra: confirma. Si no: avisa cuánto falta.
              if (!tender[active] && missing > 0) exact();
              else submit();
            }
          }}
        />
      </div>
      {am.kind === "credit" && customer && (
        <div className="tabular mt-2 grid grid-cols-3 gap-2 rounded-2xl bg-[#ff2d55]/[0.06] px-3 py-2 text-center ring-1 ring-[#ff2d55]/15" data-testid="credit-info">
          <div><div className="text-[11px] text-ink-2">Debe</div><div className="text-[14px] font-semibold">{formatMoney(customer.balance)}</div></div>
          <div><div className="text-[11px] text-ink-2">Cupo</div><div className="text-[14px] font-semibold">{formatMoney(customer.limit)}</div></div>
          <div><div className="text-[11px] text-ink-2">Disponible</div><div className={clsx("text-[14px] font-semibold", available > 0 ? "text-ok" : "text-danger")}>{formatMoney(available)}</div></div>
        </div>
      )}
      {am.kind === "credit" ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button type="button" onClick={exact} onPointerDown={(e) => e.preventDefault()} disabled={missing === 0}
            className={clsx("rounded-xl bg-ink px-4 font-semibold text-white transition active:scale-95 disabled:opacity-30", tablet ? "h-12 text-[15px]" : "h-10 text-[13px]")}>Fiar lo que falta</button>
          <p className="flex-1 basis-48 self-center text-[12px] text-ink-2">Puedes combinar: pon primero lo que paga (efectivo, datáfono…) y el resto queda fiado.</p>
        </div>
      ) : (
      <div className={clsx("mt-2 grid gap-1.5", tablet ? "grid-cols-4 gap-2" : "grid-cols-4 sm:grid-cols-7")}>
        {COP_BILLS.map((c) => (
          <button key={c} type="button" onClick={() => bill(c)} onPointerDown={(e) => e.preventDefault()} aria-label={`Sumar ${formatMoney(c)}`}
            className={clsx("tabular rounded-xl border border-line bg-surface font-semibold transition hover:border-accent hover:text-accent active:scale-95", tablet ? "h-12 text-[15px]" : "h-10 text-[13px]")}>
            +{billLabel(c)}
          </button>
        ))}
        <button type="button" onClick={exact} onPointerDown={(e) => e.preventDefault()} disabled={missing === 0}
          className={clsx("rounded-xl bg-ink font-semibold text-white transition active:scale-95 disabled:opacity-30", tablet ? "h-12 text-[15px]" : "h-10 text-[13px]")}>Exacto</button>
      </div>
      )}
      {am.kind === "other" && (am.channels?.length || am.asksReference) ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {am.channels?.map((c) => (
            <button key={c} type="button" onClick={() => setDetail(am, { channel: c })} aria-pressed={detail(am).channel === c}
              className={clsx("rounded-full border px-3 py-1.5 text-[12px] font-medium transition", detail(am).channel === c ? "border-ink bg-ink text-white" : "border-line text-ink-2 hover:text-ink")}>{c}</button>
          ))}
          {am.asksReference && (
            <input value={detail(am).reference} onChange={(e) => setDetail(am, { reference: e.target.value.slice(0, 40) })} placeholder={am.channels?.length ? "Comprobante (opcional)" : "Nº aprobación (opcional)"}
              aria-label={`Referencia de ${am.name}`} className="h-8 min-w-0 flex-1 basis-40 rounded-lg border border-line bg-surface-2 px-2 text-[13px] outline-none focus:border-accent" />
          )}
        </div>
      ) : null}
    </div>
  );

  const transferCard = transfer && (
    <TransferCard m={transfer} amount={amountForActive} big={tablet} onFull={() => setQrFull(true)} />
  );

  const discountField = canDiscount && (
    <div className="mt-3">
      {showDiscount || discount ? (
        <label className="flex items-center justify-between gap-3 text-sm text-ink-2">
          Descuento a la venta
          <div className="w-40"><MoneyInput value={discount} onValue={(v) => { setDiscount(v); setError(null); }} placeholder="0" maxCents={total} className="h-9" aria-label="Descuento a la venta" autoFocus={showDiscount && !discount} /></div>
        </label>
      ) : (
        <button type="button" onClick={() => setShowDiscount(true)} className="inline-flex items-center gap-1 text-[13px] font-medium text-accent">Aplicar descuento <ChevronDown className="size-3.5" /></button>
      )}
    </div>
  );

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-x-0 top-0 z-50 flex h-dvh items-end justify-center sm:items-center sm:p-4" style={vv ? { top: vv.top, height: vv.h } : undefined}>
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-labelledby="pay-title" className={clsx("relative flex max-h-full w-full flex-col overflow-hidden rounded-t-[24px] bg-surface shadow-2xl sm:max-h-[96%] sm:rounded-[24px]", tablet ? "max-w-4xl" : "max-w-lg")}>
        <div className="shrink-0 px-5 pb-3 pt-4 text-center">
          <button onClick={onClose} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
          <h2 id="pay-title" className="text-[13px] text-ink-2">Total a cobrar</h2>
          <div className={clsx("tabular font-semibold tracking-tight", tablet ? "text-[44px] leading-tight" : "text-[36px] leading-tight")}>{formatMoney(due)}</div>
          {disc > 0 && <div className="tabular text-xs text-ink-2">Antes {formatMoney(total)} · descuento {formatMoney(disc)}</div>}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {tablet ? (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-4">
                {methodsGrid}
                {amountField}
                {discountField}
              </div>
              <div>
                {transferCard}
                {(!transfer || keypadOpen) && <Keypad className={clsx(transfer && "mt-3")} value={tender[active] ? String(Math.round(tender[active] / 100)) : ""} onChange={(v) => typed(active, v)} />}
                {transfer && <button type="button" onClick={() => setKeypadOpen((o) => !o)} className="mt-2 w-full rounded-xl py-2 text-[13px] font-medium text-accent">{keypadOpen ? "Ocultar teclado" : "Mostrar teclado numérico"}</button>}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {methodsGrid}
              {amountField}
              {transferCard}
              {discountField}
              <p className="hidden text-[11px] text-ink-2 md:block"><kbd className="kbd">↑↓</kbd> o <kbd className="kbd">Alt+1…{methods.length}</kbd> método · <kbd className="kbd">Enter</kbd> vacío = completa lo que falta · <kbd className="kbd">Enter</kbd> o <kbd className="kbd">F9</kbd> confirma</p>
            </div>
          )}
        </div>

        {/* Pie fijo: siempre a la vista, también con el teclado del celular abierto */}
        <div className="shrink-0 border-t border-line bg-surface px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] text-ink-2">Recibido</div>
              <div className="tabular text-lg font-semibold leading-tight">{formatMoney(received)}</div>
              {credit > 0 && <div className="tabular text-[12px] font-medium text-[#d30f45]" data-testid="pay-credit">Fiado {formatMoney(credit)}</div>}
            </div>
            <div className="text-right" aria-live="polite">
              <div className={clsx("text-[12px] font-medium", missing ? "text-danger" : overNonCash ? "text-danger" : "text-ok")}>{missing ? "Falta" : overNonCash ? "Sobra en datáfono/transferencia/fiado" : "Vuelto"}</div>
              <div className={clsx("tabular font-bold leading-none tracking-tight", missing || overNonCash ? "text-danger" : "text-ok", tablet ? "text-[40px]" : "text-[32px]")} data-testid="pay-change">
                {formatMoney(missing || (overNonCash ? paid - due : change))}
              </div>
            </div>
          </div>
          {overLimit && summary.ready && (
            <div className="mt-2 flex items-center gap-2 rounded-2xl bg-[#ff9500]/10 px-3 py-2 ring-1 ring-[#ff9500]/25">
              <label htmlFor="admin-pin" className="min-w-0 flex-1 text-[13px] font-medium text-ink">Pasa el cupo. Autoriza el administrador con su PIN</label>
              <input id="admin-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="PIN"
                value={adminPin} onChange={(e) => { setError(null); setAdminPin(e.target.value.replace(/\D/g, "").slice(0, 6)); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
                className="tabular w-24 rounded-xl border border-line bg-surface px-3 py-2 text-center text-lg tracking-[0.3em] outline-none focus:ring-2 focus:ring-accent" data-testid="admin-pin" />
            </div>
          )}
          {(error || overNonCash || (creditError && !(overLimit && pinOk))) && <p role="alert" className="mt-2 text-center text-sm text-danger">{error ?? creditError ?? "Datáfono, transferencia y fiado no pueden pasar del total: el vuelto solo sale del efectivo."}</p>}
          <Button size="lg" className={clsx("mt-3 w-full", tablet ? "h-16 rounded-2xl text-lg" : "h-14 rounded-2xl text-base")} disabled={!ready} pending={pending} pendingText="Cobrando…" onClick={submit}>
            <Check className="size-5" /> Confirmar cobro <kbd className="hidden rounded bg-white/20 px-1.5 text-xs font-normal md:inline">F9</kbd>
          </Button>
        </div>
      </div>
      {qrFull && transfer && <QrFullscreen m={transfer} amount={amountForActive} onClose={() => setQrFull(false)} />}
    </div>,
    document.body,
  );
}

function CopyKey({ value }: { value: string }) {
  return (
    <button type="button" onClick={() => navigator.clipboard?.writeText(value).then(() => toast.success("Llave copiada", { duration: 1500 }), () => {})}
      className="rounded-full p-1 text-ink-2 hover:bg-surface-2 hover:text-ink" aria-label="Copiar llave"><Copy className="size-3.5" /></button>
  );
}

/** Datos para que el cliente transfiera: QR grande, llave y titular. */
function TransferCard({ m, amount, big, onFull }: { m: PayMethod; amount: number; big: boolean; onFull: () => void }) {
  return (
    <section aria-label={`Datos para pagar con ${m.name}`} className="rounded-2xl border border-line bg-surface-2/60 p-4">
      <div className={clsx("flex flex-col items-center gap-3 text-center", !big && "sm:flex-row sm:items-center sm:gap-4 sm:text-left")}>
        {m.qrUrl && (
          <button type="button" onClick={onFull} className="rounded-2xl bg-white p-2 shadow-card ring-1 ring-line" aria-label="Mostrar el QR a pantalla completa">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagen propia servida con sesión */}
            <img src={m.qrUrl} alt={`QR para pagar con ${m.name}`} className={clsx("object-contain", big ? "size-60" : "size-52 sm:size-40")} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-ink-2">Pagar {formatMoney(amount)} con {m.name}</div>
          {m.payKey && <div className={clsx("mt-1 flex items-center justify-center gap-1 text-[20px] font-semibold tracking-tight", !big && "sm:justify-start")}><span className="break-all">{m.payKey}</span><CopyKey value={m.payKey} /></div>}
          {m.payHolder && <div className="text-sm text-ink-2">A nombre de <span className="font-medium text-ink">{m.payHolder}</span></div>}
          <Button type="button" variant="secondary" className="mt-3" onClick={onFull}><Maximize2 className="size-4" /> Mostrar al cliente</Button>
        </div>
      </div>
    </section>
  );
}

/** El QR a pantalla completa para girar la pantalla hacia el cliente. Toca o Esc para volver. */
function QrFullscreen({ m, amount, onClose }: { m: PayMethod; amount: number; onClose: () => void }) {
  useEffect(() => {
    // En captura: Esc cierra solo esta vista, no el cobro
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal aria-label="QR para el cliente" className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5 bg-white p-6 text-center" onClick={onClose}>
      <div className="text-lg text-ink-2">Paga con {m.name}</div>
      <div className="tabular text-[44px] font-bold leading-none tracking-tight">{formatMoney(amount)}</div>
      {m.qrUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- imagen propia servida con sesión
        <img src={m.qrUrl} alt={`QR para pagar con ${m.name}`} className="max-h-[58dvh] w-auto max-w-[90vw] object-contain" />
      )}
      {m.payKey && <div className="break-all text-[28px] font-semibold tracking-tight">{m.payKey}</div>}
      {m.payHolder && <div className="text-lg text-ink-2">A nombre de <span className="font-medium text-ink">{m.payHolder}</span></div>}
      <button type="button" onClick={onClose} className="mt-2 inline-flex items-center gap-2 rounded-full bg-surface-2 px-5 py-2.5 text-sm font-medium text-ink-2" autoFocus><X className="size-4" /> Volver al cobro</button>
    </div>
  );
}
