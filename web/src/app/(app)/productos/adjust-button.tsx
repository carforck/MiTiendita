"use client";
import { useState, useTransition } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { adjustStockAction } from "@/app/actions";
import { Button, Input, Label } from "@/components/ui";
import { toast } from "@/components/toast";

export function AdjustButton({ productId, name, stock }: { productId: number; name: string; stock: number }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-ink-2 hover:bg-line/50 hover:text-ink" aria-label={`Ajustar stock de ${name}`}><SlidersHorizontal className="size-4" /></button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center text-left sm:items-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <form
            role="dialog" aria-modal aria-labelledby={`adj-${productId}`}
            className="relative max-h-[92dvh] w-full max-w-sm space-y-4 overflow-y-auto rounded-t-[24px] bg-surface p-6 shadow-2xl sm:rounded-[24px]"
            // onSubmit (no action): si el servidor rechaza, lo digitado no se borra
            onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); start(async () => {
              const sign = fd.get("dir") === "out" ? -1 : 1;
              const delta = sign * Math.abs(Number(fd.get("qty")));
              const reason = String(fd.get("reason"));
              setError(null);
              const r = await toast.promise(adjustStockAction(productId, delta, reason), {
                loading: "Guardando ajuste de stock…",
                success: (d) => ({ message: `Stock de ${name}: ${stock} → ${d.after}`, detail: `${delta > 0 ? "Entrada" : "Salida"} de ${Math.abs(delta)} · ${reason.trim()}` }),
                error: () => null, // se explica en el formulario
              });
              if (r.ok) setOpen(false); else setError(r.message);
            }); }}
          >
            <button type="button" onClick={() => setOpen(false)} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
            <div><h2 id={`adj-${productId}`} className="text-lg font-semibold">Ajustar stock</h2><p className="text-sm text-ink-2">{name} · stock actual {stock}</p></div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label className="flex cursor-pointer justify-center rounded-xl border border-line py-2 has-checked:border-accent has-checked:bg-accent-soft has-checked:text-accent"><input type="radio" name="dir" value="in" defaultChecked className="sr-only" />Entrada</label>
              <label className="flex cursor-pointer justify-center rounded-xl border border-line py-2 has-checked:border-danger has-checked:bg-danger/10 has-checked:text-danger"><input type="radio" name="dir" value="out" className="sr-only" />Salida</label>
            </div>
            <div><Label htmlFor={`q-${productId}`}>Cantidad</Label><Input id={`q-${productId}`} name="qty" type="number" min={1} step={1} required className="tabular" /></div>
            <div><Label htmlFor={`r-${productId}`}>Motivo</Label><Input id={`r-${productId}`} name="reason" required placeholder="Ej. conteo físico, producto vencido" /></div>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <Button size="lg" className="w-full" pending={pending} pendingText="Guardando ajuste…">Guardar ajuste</Button>
          </form>
        </div>
      )}
    </>
  );
}
