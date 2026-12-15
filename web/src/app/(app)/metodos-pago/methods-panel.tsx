"use client";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Camera, ImagePlus, Pencil, Plus, QrCode, Trash2, X } from "lucide-react";
import { Badge, Button, Card, Input, Label } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { Sheet } from "@/components/sheet";
import { RecordActions } from "@/components/record-actions";
import { removeMethodQrAction, saveMethodAction, uploadMethodQrAction } from "./actions";
import { toast } from "@/components/toast";

export interface MethodItem {
  id: number; name: string; kind: "cash" | "other"; icon: string; active: boolean; channels: string[]; asksReference: boolean; payments: number;
  payKey: string; payHolder: string; qrUrl: string | null;
}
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
        <Button className="mt-1" onClick={() => setDraft({ id: null, kind: "other", name: "", icon: "smartphone", channels: [], asksReference: true, payKey: "", payHolder: "", qrUrl: null })}>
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
                  {x.qrUrl && <Badge tone="accent">QR de cobro</Badge>}
                  {!x.active && <Badge>Inactivo</Badge>}
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {x.channels.map((c) => <span key={c} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-ink-2">{c}</span>)}
                  {x.payKey && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-ink-2">Llave: {x.payKey}</span>}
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
  // QR: blob nuevo por subir, o "remove" para quitar el actual al guardar
  const [qr, setQr] = useState<Blob | "remove" | null>(null);
  const addChannel = () => {
    const c = channel.trim();
    if (c && !d.channels.some((x) => x.toLowerCase() === c.toLowerCase())) setD({ ...d, channels: [...d.channels, c] });
    setChannel("");
  };
  const save = () => start(async () => {
    setError(null);
    const payload = { name: d.name, icon: d.icon, channels: d.channels, asksReference: d.asksReference, payKey: d.payKey, payHolder: d.payHolder };
    const r = await toast.promise(saveMethodAction(d.id, payload), {
      loading: d.id ? "Guardando método de pago…" : "Creando método de pago…",
      success: { message: d.id ? `Método «${d.name.trim()}» actualizado` : `Método «${d.name.trim()}» creado`, detail: d.id ? undefined : "Ya aparece al cobrar en Vender" },
      error: () => null, // se explica en el formulario
    });
    if (!r.ok) return setError(r.message);
    if (qr) {
      const id = r.data.id;
      const q = await toast.promise(
        qr === "remove" ? removeMethodQrAction(id) : (() => { const f = new FormData(); f.set("qr", qr, "qr.jpg"); return uploadMethodQrAction(id, f); })(),
        { loading: qr === "remove" ? "Quitando el QR…" : "Subiendo el QR…", success: { message: qr === "remove" ? "QR quitado" : "QR de cobro guardado", detail: qr === "remove" ? undefined : "El cajero lo verá al cobrar con este método" }, error: () => null },
      );
      if (!q.ok) { router.refresh(); setD({ ...d, id }); return setError(`El método se guardó, pero el QR no: ${q.message}`); }
    }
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
            <fieldset className="space-y-3 rounded-2xl border border-line p-4">
              <legend className="px-1 text-[13px] font-semibold text-ink">Datos para que el cliente te transfiera <span className="font-normal text-ink-3">(opcional)</span></legend>
              <p className="-mt-1 text-xs text-ink-3">Al cobrar con este método, Vender muestra el QR, la llave y el titular en grande para que el cliente escanee o copie.</p>
              <QrField current={d.qrUrl} pending={qr} onPick={setQr} />
              <div>
                <Label htmlFor="m-key">Llave Bre-B o número de cuenta</Label>
                <Input id="m-key" value={d.payKey} onChange={(e) => setD({ ...d, payKey: e.target.value })} maxLength={60} placeholder="Ej. @mitienda, 300 123 4567 o Ahorros 123-456789-01" autoComplete="off" />
              </div>
              <div>
                <Label htmlFor="m-holder">Titular</Label>
                <Input id="m-holder" value={d.payHolder} onChange={(e) => setD({ ...d, payHolder: e.target.value })} maxLength={60} placeholder="Ej. Tienda Doña Rosa" autoComplete="off" />
              </div>
            </fieldset>
          </>
        )}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" pending={pending} pendingText="Guardando…">Guardar</Button>
      </form>
    </Sheet>
  );
}

/**
 * Reduce la imagen en el navegador (máx. 1600 px, JPEG). Pinta fondo blanco antes:
 * muchos QR vienen en PNG transparente y en JPEG el fondo quedaría negro (ilegible).
 */
async function shrinkQr(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file; // formato que el navegador no decodifica: que decida el servidor
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.92));
}

/** QR de cobro: "Tomar foto" abre la cámara; "Subir" elige la imagen que da el banco o la billetera. */
function QrField({ current, pending, onPick }: { current: string | null; pending: Blob | "remove" | null; onPick: (b: Blob | "remove" | null) => void }) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = pending === "remove" ? null : pending && preview ? preview : current;
  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    const b = await shrinkQr(f); // el servidor la valida (JPG/PNG/WebP, máx. 6 MB) y la deja en WebP
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(b));
    onPick(b);
    setBusy(false);
  };
  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob) o ruta propia
          <img src={shown} alt="QR de cobro" className="size-24 rounded-2xl border border-line bg-white object-contain" />
        ) : (
          <span className="grid size-24 place-items-center rounded-2xl border border-dashed border-line bg-surface-2 text-ink-3"><QrCode className="size-10" /></span>
        )}
        {pending instanceof Blob && <span className="absolute -right-1 -top-1 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">Nuevo</span>}
      </div>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => camRef.current?.click()}><Camera className="size-4" /> Tomar foto</Button>
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus className="size-4" /> Subir QR</Button>
          {(pending instanceof Blob || (current && pending !== "remove")) && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label="Quitar QR"
              onClick={() => { if (pending instanceof Blob) { onPick(null); setPreview(null); } else onPick("remove"); }}>
              <Trash2 className="size-4" /> {pending instanceof Blob ? "Descartar" : "Quitar"}
            </Button>
          )}
          {pending === "remove" && <Button type="button" variant="ghost" size="sm" onClick={() => onPick(null)}>Deshacer</Button>}
        </div>
        <p className="text-xs text-ink-2">{busy ? "Procesando…" : pending === "remove" ? "El QR se quitará al guardar." : "JPG, PNG o WebP, hasta 6 MB. Usa el QR que te da tu banco o billetera."}</p>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Archivo del QR" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
