"use client";
/**
 * Cierre ciego en 2 pasos:
 *  1. Contar: billetes y monedas (y el fondo aparte si lo hay) SIN ver lo esperado. «Confirmar conteo» lo deja fijo.
 *  2. Resultado: el servidor compara. Si la diferencia está dentro del umbral, la caja queda cerrada;
 *     si lo pasa, pide la justificación (el conteo ya no se puede cambiar) y cierra con ella.
 */
import { useState, useTransition } from "react";
import Link from "next/link";
import clsx from "clsx";
import { CircleCheck, FileText, Lock, TriangleAlert } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { Button, Input, Label } from "@/components/ui";
import { MoneyInput } from "@/components/money-input";
import { toast } from "@/components/toast";
import { formatMoney } from "@/lib/format";
import { toCents } from "@/domain/money";
import { JUSTIFICATION_MIN, JUSTIFY_THRESHOLD, differenceLabel, sumDenominations, type CloseStatus, type DenominationCount } from "@/domain/cash";
import { closeShiftAction } from "./actions";
import { DenominationCounter } from "./denomination-counter";

type Pocket = { expected: number; counted: number; difference: number; status: CloseStatus };
type Outcome = { drawer: Pocket; fund: Pocket | null; sessionId?: number };

export function CloseFlow({ sessionId, hasFund: initialFund, onClose }: { sessionId: number; hasFund: boolean; onClose: () => void }) {
  const [hasFund] = useState(initialFund); // al cerrar, la página se recarga sin turno: se conserva lo de al abrir la hoja
  const [count, setCount] = useState<DenominationCount>({});
  const [fund, setFund] = useState("");
  const [notes, setNotes] = useState("");
  const [step, setStep] = useState<"count" | "justify" | "done">("count");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [why, setWhy] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const total = sumDenominations(count);
  const fundCents = toCents(fund || "0");

  const submit = (justification: string | null) => {
    setErr(null);
    start(async () => {
      const r = await toast.promise(
        closeShiftAction({ denominations: count, fundCounted: hasFund ? fund || "0" : null, notes, justification }),
        {
          loading: justification ? "Cerrando caja…" : "Comparando tu conteo…",
          loadingDetail: justification ? "Paso 2 de 2 · Guardando el arqueo y la justificación" : "Paso 1 de 2 · Confirmando el conteo",
          success: (x) => ({
            tone: x.status === "cuadra" && (!x.fund || x.fund.status === "cuadra") ? "success" : "warn",
            message: `Caja cerrada · ${differenceLabel(x.difference, formatMoney)}`,
            detail: `Esperado ${formatMoney(x.expected)} · Contado ${formatMoney(x.counted)}`,
            duration: 10000,
          }),
          // La diferencia grande no es un error: se muestra en la hoja para justificarla
          error: (m) => (m.startsWith("La diferencia pasa") ? null : m),
        },
      );
      if (r.ok) {
        const x = r.data;
        setOutcome({ sessionId: x.sessionId, drawer: { expected: x.expected, counted: x.counted, difference: x.difference, status: x.status }, fund: x.fund });
        setStep("done");
      } else if (r.code === "needs_justification" && r.data) {
        setOutcome({ drawer: r.data as unknown as Pocket, fund: (r.data.fund as Pocket | null) ?? null });
        setStep("justify");
      } else {
        setErr(r.message);
      }
    });
  };

  const subtitle = step === "count" ? "Paso 1 de 2 · Cuenta el efectivo" : step === "justify" ? "Paso 2 de 2 · Explica la diferencia" : "Turno cerrado";
  return (
    <Sheet title={step === "done" ? "Caja cerrada" : "Cerrar caja"} subtitle={subtitle} wide onClose={() => !pending && onClose()}>
      {step === "count" && (
        <form onSubmit={(e) => { e.preventDefault(); if (total > 0 || window.confirm("El conteo está en $ 0. ¿Seguro que el cajón quedó vacío?")) submit(null); }}>
          <p className="mb-3 rounded-xl bg-accent-soft px-3 py-2 text-[13px] leading-snug text-[#0a5bc4]">
            Cierre ciego: cuenta billete por billete. Verás si cuadra después de confirmar, y el conteo ya no se podrá cambiar.
          </p>
          <DenominationCounter value={count} onChange={setCount} disabled={pending} />
          {hasFund && (
            <div className="mt-4">
              <Label htmlFor="fundCounted">Efectivo contado en el fondo aparte</Label>
              <MoneyInput id="fundCounted" value={fund} onValue={setFund} placeholder="0" disabled={pending} />
            </div>
          )}
          <div className="mt-4"><Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observaciones (opcional)" aria-label="Observaciones" disabled={pending} /></div>
          {err && <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
          <div className="sticky bottom-[calc(-1*max(1.5rem,env(safe-area-inset-bottom)))] -mx-6 -mb-[max(1.5rem,env(safe-area-inset-bottom))] mt-4 border-t border-line bg-surface/95 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-ink-2">Total contado en el cajón</span>
              <span className="tabular text-[26px] font-semibold tracking-tight" data-testid="count-total">{formatMoney(total)}</span>
            </div>
            <Button type="submit" variant="danger" size="lg" className="mt-2 w-full" disabled={hasFund && fundCents === null} pending={pending} pendingText="Comparando…">
              <Lock className="size-4" /> Confirmar conteo
            </Button>
          </div>
        </form>
      )}

      {step !== "count" && outcome && (
        <div className="space-y-3">
          <Result label="Cajón" p={outcome.drawer} />
          {outcome.fund && <Result label="Fondo aparte" p={outcome.fund} />}

          {step === "justify" && (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit(why); }}>
              <p className="flex gap-2 rounded-xl bg-warn/12 px-3 py-2 text-[13px] leading-snug text-[#a35a00]">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                La diferencia pasa de {formatMoney(JUSTIFY_THRESHOLD)}. Para cerrar, explica qué pasó. Queda en el turno y en la auditoría.
              </p>
              <div>
                <Label htmlFor="justification">Justificación</Label>
                <textarea id="justification" value={why} onChange={(e) => setWhy(e.target.value)} rows={3} maxLength={500} required minLength={JUSTIFICATION_MIN} autoFocus disabled={pending}
                  placeholder="Ej.: di mal un vuelto de $5.000 a las 3 p. m."
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-[15px] outline-none focus:border-accent" />
                <p className="mt-1 text-xs text-ink-2">Mínimo {JUSTIFICATION_MIN} caracteres.</p>
              </div>
              {err && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
              <Button type="submit" variant="danger" size="lg" className="w-full" disabled={why.trim().length < JUSTIFICATION_MIN} pending={pending} pendingText="Cerrando caja…">
                <Lock className="size-4" /> Cerrar caja con justificación
              </Button>
            </form>
          )}

          {step === "done" && (
            <div className="grid grid-cols-2 gap-2 pt-2">
              <Link href={`/caja/turno/${outcome.sessionId ?? sessionId}`} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-surface-2 font-medium"><FileText className="size-4" /> Ver reporte Z</Link>
              <Button size="lg" onClick={onClose} autoFocus>Listo</Button>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}

function Result({ label, p }: { label: string; p: Pocket }) {
  const ok = p.difference === 0;
  return (
    <div className="rounded-2xl border border-line p-3 text-sm" data-testid={`result-${label}`}>
      <div className="mb-1.5 font-medium">{label}</div>
      <dl className="tabular space-y-1">
        <div className="flex justify-between"><dt className="text-ink-2">Contado</dt><dd>{formatMoney(p.counted)}</dd></div>
        <div className="flex justify-between"><dt className="text-ink-2">Esperado</dt><dd>{formatMoney(p.expected)}</dd></div>
      </dl>
      <p className={clsx("mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold", ok ? "bg-ok/10 text-ok" : p.difference > 0 ? "bg-warn/12 text-[#a35a00]" : "bg-danger/10 text-danger")}>
        {ok ? <CircleCheck className="size-4" /> : <TriangleAlert className="size-4" />}
        {differenceLabel(p.difference, formatMoney)}
      </p>
    </div>
  );
}
