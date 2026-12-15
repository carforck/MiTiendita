"use client";
import { useState } from "react";
import clsx from "clsx";
import { Plus } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { Button, Input, Label } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { Keypad } from "@/components/keypad";
import { MoneyInput } from "@/components/money-input";
import { formatMoney, formatTyping, toCents } from "@/domain/money";
import { QUICK_DEFAULT_NAME, QUICK_MSG, QUICK_NAME_MAX, validateQuickLine } from "@/domain/quick-sale";

export type QuickItem = { name: string; price: number; categoryId: number | null };

/** Venta rápida por monto: para lo que no tiene código (pan, una bolsa…). No toca el inventario. */
export function QuickSaleSheet({ categories, tablet, onAdd, onClose }: {
  categories: { id: number; name: string; icon: string; color: string }[]; tablet: boolean;
  onAdd: (q: QuickItem) => void; onClose: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cents = toCents(amount || "0") ?? 0;

  const submit = () => {
    const v = validateQuickLine({ description: desc, amount: cents, categoryId: cat });
    if (!v.ok) return setError(QUICK_MSG[v.error]);
    onAdd({ name: v.line.name, price: v.line.amount, categoryId: v.line.categoryId });
  };

  return (
    <Sheet title="Venta rápida" subtitle="Cobra un monto sin buscar producto. No descuenta inventario." onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div>
          <Label htmlFor="q-amount">Monto</Label>
          <MoneyInput id="q-amount" value={amount} onValue={(v) => { setAmount(v); setError(null); }} placeholder="0" autoFocus={!tablet}
            inputMode={tablet ? "none" : "numeric"} enterKeyHint="done" className="h-14 rounded-2xl text-[24px] font-semibold" />
          {tablet && <Keypad className="mt-2" value={amount.replace(/\D/g, "")} onChange={(v) => { setAmount(formatTyping(v, 0)); setError(null); }} />}
        </div>
        <div>
          <Label htmlFor="q-desc">Descripción <span className="font-normal text-ink-3">(opcional)</span></Label>
          <Input id="q-desc" value={desc} onChange={(e) => { setDesc(e.target.value); setError(null); }} maxLength={QUICK_NAME_MAX} placeholder={QUICK_DEFAULT_NAME} autoComplete="off" enterKeyHint="done" />
        </div>
        {categories.length > 0 && (
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Categoría <span className="font-normal text-ink-3">(opcional)</span></legend>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}
                  className={clsx("flex h-9 items-center gap-1.5 rounded-full border pl-1 pr-3 text-[13px] font-medium transition", cat === c.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink-3")}>
                  <IconTile name={c.icon} color={c.color} size="sm" solid={cat === c.id} className="!size-7 !rounded-full" /> {c.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" disabled={cents <= 0}><Plus className="size-4" /> Agregar {cents > 0 ? formatMoney(cents) : ""}</Button>
      </form>
    </Sheet>
  );
}
