"use client";
import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import clsx from "clsx";
import { formatTyping, toCents } from "@/domain/money";

const SIG = /[\d,]/;

/**
 * Campo de pesos (COP): pone los puntos de miles mientras se digita y valida en el momento.
 * Controlado (value/onChange) o no controlado (defaultValue + name, para formularios).
 * Por defecto sin decimales: en Colombia se cobra en pesos enteros.
 */
export function MoneyInput({ value, defaultValue, onValue, decimals = 0, maxCents, error: externalError, className, prefix = true, ...p }:
  Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange" | "prefix"> & {
    value?: string; defaultValue?: string; onValue?: (v: string) => void; decimals?: number; maxCents?: number; error?: string | null; prefix?: boolean;
  }) {
  const [inner, setInner] = useState(() => formatTyping(defaultValue ?? "", decimals));
  const v = value ?? inner;
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    if (caret.current !== null && ref.current && document.activeElement === ref.current) ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const cents = v === "" ? null : toCents(v);
  const invalid = v !== "" && (cents === null || (maxCents !== undefined && cents > maxCents));
  const msg = externalError ?? (invalid ? (cents === null ? "Monto no válido" : `Máximo ${formatTyping(String(Math.floor(maxCents! / 100)))}`) : null);

  return (
    <div>
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-2">$</span>}
        <input
          ref={ref} {...p} value={v} inputMode={p.inputMode ?? (decimals ? "decimal" : "numeric")} autoComplete="off"
          aria-invalid={!!msg || undefined}
          onChange={(e) => {
            let raw = e.target.value;
            const at = e.target.selectionStart ?? raw.length;
            // Un "." digitado se toma como coma decimal (los puntos de miles los pone el campo)
            if ((e.nativeEvent as InputEvent).data === "." && decimals > 0) raw = raw.slice(0, at - 1) + "," + raw.slice(at);
            const sig = [...raw.slice(0, at)].filter((c) => SIG.test(c)).length;
            const next = formatTyping(raw, decimals);
            let pos = 0, seen = 0;
            while (pos < next.length && seen < sig) { if (SIG.test(next[pos])) seen++; pos++; }
            caret.current = pos;
            if (value === undefined) setInner(next);
            onValue?.(next);
          }}
          className={clsx(
            "tabular h-10 w-full rounded-xl border bg-surface-2 pr-3 text-right text-sm text-ink outline-none transition placeholder:text-ink-3 focus:bg-surface focus:ring-4",
            prefix ? "pl-7" : "pl-3",
            msg ? "border-danger focus:ring-danger/15" : "border-line focus:border-accent focus:ring-accent-soft",
            className,
          )}
        />
      </div>
      {msg && <p className="mt-1 text-xs text-danger" role="alert">{msg}</p>}
    </div>
  );
}
