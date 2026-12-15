"use client";
import { useState, useTransition } from "react";
import { ChevronRight, Plus, X } from "lucide-react";
import { Button, Card, Input, Label } from "@/components/ui";
import { IconTile, type Tint } from "@/components/icons";
import { ColorPicker, IconPicker } from "../pickers";
import { saveCategoryAction } from "../actions";
import { toast } from "@/components/toast";
import { RecordActions } from "@/components/record-actions";
import { Badge } from "@/components/ui";

interface Cat { id: number; name: string; icon: string; color: string; active: boolean; products: number }
type Draft = { id: number | null; name: string; icon: string; color: string; active?: boolean };

export function CategoryManager({ categories }: { categories: Cat[] }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setDraft({ id: null, name: "", icon: "shopping-basket", color: "green" })}><Plus className="size-4" /> Nueva categoría</Button>
      </div>
      <Card>
        <ul className="divide-y divide-line">
          {categories.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setDraft({ id: c.id, name: c.name, icon: c.icon, color: c.color, active: c.active })}
                className={`flex w-full items-center gap-3 px-5 py-3 text-left transition hover:bg-surface-2 ${c.active ? "" : "opacity-60"}`} aria-label={`Editar categoría ${c.name}`}>
                <IconTile name={c.icon} color={c.color} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate font-medium">{c.name}</span>{!c.active && <Badge>Inactiva</Badge>}</div>
                  <div className="tabular text-xs text-ink-2">{c.products} {c.products === 1 ? "producto" : "productos"}</div>
                </div>
                <ChevronRight className="size-4 text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {draft && <CategoryDialog key={draft.id ?? "new"} initial={draft} onClose={() => setDraft(null)} />}
    </>
  );
}

function CategoryDialog({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <form
        role="dialog" aria-modal aria-labelledby="cat-dlg-title"
        className="relative max-h-[92dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-[24px] bg-surface p-6 shadow-2xl sm:rounded-[24px]"
        action={() => start(async () => {
          setError(null);
          const r = await toast.promise(saveCategoryAction(d.id, { name: d.name, icon: d.icon, color: d.color }), {
            loading: d.id ? "Guardando categoría…" : "Creando categoría…",
            success: { message: d.id ? `Categoría «${d.name.trim()}» actualizada` : `Categoría «${d.name.trim()}» creada` },
            error: () => null, // se explica en el formulario
          });
          if (r.ok) onClose(); else setError(r.message);
        })}
      >
        <button type="button" onClick={onClose} className="absolute right-4 top-4 rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        <div className="flex items-center gap-3">
          <IconTile name={d.icon} color={d.color} size="lg" />
          <div>
            <h2 id="cat-dlg-title" className="text-lg font-semibold">{d.id ? "Editar categoría" : "Nueva categoría"}</h2>
            <p className="text-sm text-ink-2">{d.name || "Sin nombre"}</p>
          </div>
        </div>
        <div>
          <Label htmlFor="cat-name">Nombre</Label>
          <Input id="cat-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} required maxLength={60} placeholder="Ej. Frutas y verduras" autoFocus />
        </div>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Color</span>
          <ColorPicker value={d.color} onChange={(color: Tint) => setD({ ...d, color })} />
        </div>
        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Ícono</span>
          <IconPicker value={d.icon} onChange={(icon) => icon && setD({ ...d, icon })} color={d.color} label="Ícono de la categoría" />
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" pending={pending} pendingText="Guardando…">Guardar categoría</Button>
        {d.id && (
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <span className="text-sm text-ink-2">{initial.active === false ? "Categoría inactiva" : "Categoría activa"}</span>
            <RecordActions entity="category" id={d.id} name={initial.name} active={initial.active !== false} onDone={onClose} />
          </div>
        )}
      </form>
    </div>
  );
}
