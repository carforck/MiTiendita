"use client";
import clsx from "clsx";
import { Coins, Banknote, Minus, Plus } from "lucide-react";
import { DENOMINATIONS, MAX_PIECES, type DenominationCount } from "@/domain/cash";
import { formatMoney } from "@/lib/format";

const BILL_TINT: Record<number, string> = {
  100_000_00: "bg-[#d9ecd9] text-[#2b6b2b]",
  50_000_00: "bg-[#f3e1cf] text-[#8a4b16]",
  20_000_00: "bg-[#f8eec4] text-[#7a6200]",
  10_000_00: "bg-[#f6d6d6] text-[#9b2c2c]",
  5_000_00: "bg-[#eadcc9] text-[#6b4a22]",
  2_000_00: "bg-[#d8e6f3] text-[#1f4f7a]",
};

/** Contadores de billetes y monedas colombianos; el total se calcula solo. */
export function DenominationCounter({ value, onChange, disabled }: { value: DenominationCount; onChange: (v: DenominationCount) => void; disabled?: boolean }) {
  const set = (d: number, n: number) => {
    const v = Math.max(0, Math.min(MAX_PIECES, Math.floor(Number.isFinite(n) ? n : 0)));
    const next = { ...value };
    if (v) next[String(d)] = v; else delete next[String(d)];
    onChange(next);
  };
  const group = (kind: "billete" | "moneda") => DENOMINATIONS.filter((d) => d.kind === kind);
  return (
    <div className="space-y-4">
      {(["billete", "moneda"] as const).map((kind) => (
        <section key={kind}>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-wide text-ink-2">
            {kind === "billete" ? <Banknote className="size-4" /> : <Coins className="size-4" />} {kind === "billete" ? "Billetes" : "Monedas"}
          </h3>
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {group(kind).map((d) => {
              const n = value[String(d.value)] ?? 0;
              const label = formatMoney(d.value);
              return (
                <li key={d.value} className="flex items-center gap-2 px-2.5 py-2 sm:px-3">
                  <span className={clsx("tabular w-[5.5rem] shrink-0 rounded-lg px-2 py-1 text-center text-[13px] font-semibold", kind === "billete" ? BILL_TINT[d.value] : "bg-surface-2 text-ink")}>{label}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" disabled={disabled || n === 0} onClick={() => set(d.value, n - 1)} aria-label={`Quitar uno de ${label}`}
                      className="grid size-9 place-items-center rounded-full bg-surface-2 text-ink-2 transition active:scale-95 disabled:opacity-40"><Minus className="size-4" /></button>
                    <input
                      type="text" inputMode="numeric" pattern="[0-9]*" disabled={disabled}
                      aria-label={`Cantidad de ${kind === "billete" ? "billetes" : "monedas"} de ${label}`}
                      data-denomination={d.value / 100}
                      value={n ? String(n) : ""} placeholder="0"
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => set(d.value, Number(e.target.value.replace(/\D/g, "") || 0))}
                      className="tabular h-9 w-14 rounded-lg border border-line bg-surface text-center text-[15px] font-medium outline-none focus:border-accent"
                    />
                    <button type="button" disabled={disabled} onClick={() => set(d.value, n + 1)} aria-label={`Sumar uno de ${label}`}
                      className="grid size-9 place-items-center rounded-full bg-accent-soft text-accent transition active:scale-95 disabled:opacity-40"><Plus className="size-4" /></button>
                  </div>
                  <span className={clsx("tabular ml-auto min-w-0 truncate text-right text-sm", n ? "font-medium" : "text-ink-3")}>{formatMoney(d.value * n)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
