"use client";
import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Pencil, Plus, X } from "lucide-react";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { RecordActions } from "@/components/record-actions";
import { saveMethodAction } from "./actions";
import { toast } from "@/components/toast";

export interface MethodItem { id: number; name: string; kind: "cash" | "other"; icon: string; active: boolean; channels: string[]; asksReference: boolean; payments: number }
type Draft = Omit<MethodItem, "kind" | "active" | "payments" | "id"> & { id: number | null; kind: "cash" | "other" };

const ICONS = [
  { name: "banknote", label: "Billete" }, { name: "credit-card", label: "Tarjeta" },
  { name: "smartphone", label: "Celular" }, { name: "landmark", label: "Banco" },
] as const;
const COLOR: Record<string, string> = { banknote: "green", "credit-card": "indigo", smartphone: "pink", landmark: "teal" };

export function MethodsPanel({ methods, header }: { methods: MethodItem[]; header: ReactNode }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">{header}</div>
        <Button className="mt-1" onClick={() => setDraft({ id: null, kind: "other", name: "", icon: "smartphone", channels: [], asksReference: true })}>
          <Plus className="size-4" /> Nuevo método
        </Button>
      </div>
      <Card>
        <ul className="divide-y divide-line">
          {methods.map((x) => (
            <li key={x.id} className={clsx("flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5", !x.active && "opacity-60")}>
              <IconTile name={x.icon} color={COLOR[x.icon] ?? "gray"} />
              <div className="min-w-0 flex-1 basis-48">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{x.name}</span>
                  {x.kind === "cash" && <Badge tone="ok">Da vuelto</Badge>}
                  {x.asksReference && <Badge>Pide referencia</Badge>}
                  {!x.active && <Badge>Inactivo</Badge>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {x.channels.map((c) => <span key={c} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">{c}</span>)}
                  <span className="tabular text-xs text-ink-3">{x.payments} {x.payments === 1 ? "pago registrado" : "pagos registrados"}</span>
                </div>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <Button variant="ghost" size="sm" onClick={() => setDraft({ ...x })} aria-label={`Editar ${x.name}`}>
                  <Pencil className="size-4" /><span className="hidden sm:inline">Editar</span>
                </Button>
                {x.kind !== "cash" && <RecordActions entity="method" id={x.id} name={x.name} active={x.active} compact />}
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <p className="mt-3 text-xs text-ink-3">El efectivo no se puede desactivar: es el único que da vuelto. Un método con pagos registrados no se borra, se desactiva.</p>
      {draft && <MethodDialog key={draft.id ?? "new"} initial={draft} onClose={() => setDraft(null)} />}
    </>
  );
}

function MethodDialog({ initial, onClose }: { initial: Draft; onClose: () => void }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [channel, setChannel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const addChannel = () => {
    const c = channel.trim();
    if (c && !d.channels.some((x) => x.toLowerCase() === c.toLowerCase())) setD({ ...d, channels: [...d.channels, c] });
    setChannel("");
  };
  const save = () => start(async () => {
    setError(null);
    const r = await toast.promise(saveMethodAction(d.id, { name: d.name, icon: d.icon, channels: d.channels, asksReference: d.asksReference }), {
      loading: d.id ? "Guardando método de pago…" : "Creando método de pago…",
      success: { message: d.id ? `Método «${d.name.trim()}» actualizado` : `Método «${d.name.trim()}» creado`, detail: d.id ? undefined : "Ya aparece al cobrar en Vender" },
      error: () => null, // se explica en el formulario
    });
    if (!r.ok) return setError(r.message);
    onClose(); router.refresh();
  });
  return (
    <Sheet title={d.id ? `Editar ${initial.name}` : "Nuevo método de pago"} onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div>
          <Label htmlFor="m-name">Nombre</Label>
          <Input id="m-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} required maxLength={30} placeholder="Ej. Bono regalo" autoFocus />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium text-ink-2">Ícono</legend>
          <div className="flex gap-2">
            {ICONS.map((i) => (
              <button key={i.name} type="button" onClick={() => setD({ ...d, icon: i.name })} aria-pressed={d.icon === i.name} aria-label={i.label}
                className={clsx("rounded-xl p-1 ring-2 transition", d.icon === i.name ? "ring-accent" : "ring-transparent hover:ring-line")}>
                <IconTile name={i.name} color={COLOR[i.name]} />
              </button>
            ))}
          </div>
        </fieldset>
        {d.kind !== "cash" && (
          <>
            <div>
              <Label htmlFor="m-channel">Canales (opcional)</Label>
              <p className="mb-1.5 text-xs text-ink-3">Si los pones, el cajero debe elegir uno al cobrar. Ej.: Nequi, Daviplata, Bancolombia.</p>
              <div className="flex gap-2">
                <Input id="m-channel" value={channel} onChange={(e) => setChannel(e.target.value)} maxLength={30} placeholder="Agregar canal"
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addChannel(); } }} />
                <Button type="button" variant="secondary" onClick={addChannel} aria-label="Agregar canal"><Plus className="size-4" /></Button>
              </div>
              {d.channels.length > 0 && (
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {d.channels.map((c) => (
                    <li key={c} className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-1 pl-3 pr-1 text-sm">
                      {c}
                      <button type="button" onClick={() => setD({ ...d, channels: d.channels.filter((x) => x !== c) })} className="rounded-full p-0.5 text-ink-2 hover:bg-line hover:text-ink" aria-label={`Quitar ${c}`}><X className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm">
              <span>Pedir número de referencia o aprobación</span>
              <input type="checkbox" role="switch" checked={d.asksReference} onChange={(e) => setD({ ...d, asksReference: e.target.checked })} className="size-5 accent-[var(--color-accent)]" />
            </label>
          </>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" pending={pending} pendingText="Guardando…">Guardar</Button>
      </form>
    </Sheet>
  );
}
