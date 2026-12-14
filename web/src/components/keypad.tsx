"use client";
import clsx from "clsx";
import { Delete } from "lucide-react";

/** Teclado numérico táctil (modo tablet). Trabaja sobre un texto de dígitos en pesos; convive con el teclado físico. */
export function Keypad({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const press = (k: string) => {
    if (k === "C") return onChange("");
    if (k === "⌫") return onChange(value.slice(0, -1));
    const next = (value + k).replace(/^0+(?=\d)/, "");
    if (next.length <= 10) onChange(next);
  };
  return (
    <div className={clsx("grid grid-cols-3 gap-2", className)}>
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", "000", "0", "⌫"].map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => press(k)}
          onPointerDown={(e) => e.preventDefault()} // no robar el foco: el teclado físico sigue escribiendo en el campo
          onContextMenu={(e) => { if (k === "⌫") { e.preventDefault(); press("C"); } }}
          aria-label={k === "⌫" ? "Borrar (mantén para limpiar)" : k}
          className="tabular grid h-14 place-items-center rounded-2xl bg-surface-2 text-[22px] font-medium text-ink ring-1 ring-line transition active:scale-95 active:bg-line/60"
        >
          {k === "⌫" ? <Delete className="size-6" strokeWidth={1.8} /> : k}
        </button>
      ))}
    </div>
  );
}
