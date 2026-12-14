"use client";
import clsx from "clsx";
import { Check } from "lucide-react";
import { IconTile, PRODUCT_ICONS, TINT, TINT_LABEL, tint, type Tint } from "@/components/icons";

/** Cuadrícula de íconos con semántica de radio (flechas no, pero Tab + Enter/Espacio sí). */
export function IconPicker({ value, onChange, color, inherit, label = "Ícono", disabled }: {
  value: string | null;
  onChange: (v: string | null) => void;
  color: string;
  inherit?: { icon: string; label: string }; // opción "usar el de la categoría" (value = null)
  label?: string;
  disabled?: boolean;
}) {
  const t = tint(color);
  return (
    <div role="radiogroup" aria-label={label} className="grid max-h-60 grid-cols-6 gap-1.5 overflow-y-auto rounded-2xl border border-line bg-surface-2 p-2 sm:grid-cols-8">
      {inherit && (
        <Option checked={value === null} label={inherit.label} onClick={() => onChange(null)} ring={t.ring} disabled={disabled}>
          <span className="relative">
            <IconTile name={inherit.icon} color={color} />
            <span className="absolute -bottom-1 -right-1 rounded-full bg-surface px-1 text-[9px] font-semibold text-ink-2 shadow-sm">Cat.</span>
          </span>
        </Option>
      )}
      {PRODUCT_ICONS.map((i) => (
        <Option key={i.name} checked={value === i.name} label={i.label} onClick={() => onChange(i.name)} ring={t.ring} disabled={disabled}>
          <IconTile name={i.name} color={color} />
        </Option>
      ))}
    </div>
  );
}

function Option({ checked, label, onClick, ring, disabled, children }: { checked: boolean; label: string; onClick: () => void; ring: string; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button" role="radio" aria-checked={checked} aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className={clsx("grid place-items-center rounded-[14px] p-1 transition hover:bg-black/[0.04] disabled:opacity-50", checked && `bg-surface shadow-sm ring-2 ${ring}`)}
    >
      {children}
    </button>
  );
}

/** Paleta de colores del sistema (TINT). */
export function ColorPicker({ value, onChange }: { value: string; onChange: (c: Tint) => void }) {
  return (
    <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-2.5">
      {(Object.keys(TINT) as Tint[]).map((c) => (
        <button
          key={c} type="button" role="radio" aria-checked={value === c} aria-label={TINT_LABEL[c]} title={TINT_LABEL[c]} onClick={() => onChange(c)}
          className={clsx("grid size-8 place-items-center rounded-full text-white transition active:scale-95", TINT[c].solid, value === c && `ring-2 ring-offset-2 ${TINT[c].ring}`)}
        >
          {value === c && <Check className="size-4" strokeWidth={3} />}
        </button>
      ))}
    </div>
  );
}
