"use client";
import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import { IconTile } from "@/components/icons";

/** Reduce la foto en el navegador (máx. `max` px, JPEG) para subir rápido desde el celular. */
export async function shrink(file: File, max = 1024): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) return file; // formato que el navegador no decodifica: que decida el servidor
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob((b) => res(b ?? file), "image/jpeg", 0.88));
}

/**
 * Foto de referencia: "Tomar foto" abre la cámara trasera en celular/tablet; "Subir" elige un archivo.
 * La foto queda pendiente (`onPick`) hasta guardar el producto.
 */
export function PhotoField({ current, pending, onPick, onRemove, look }: {
  current: string | null; pending: Blob | null; onPick: (b: Blob | null) => void; onRemove?: () => void;
  look: { name: string; color: string };
}) {
  const camRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = pending && preview ? preview : current;

  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    const b = await shrink(f);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(b));
    onPick(b);
    setBusy(false);
  };

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob) o ruta propia
          <img src={shown} alt="Foto del producto" className="size-24 rounded-2xl border border-line bg-white object-contain" />
        ) : (
          <IconTile {...look} size="lg" className="!size-24 !rounded-2xl [&_svg]:!size-10" />
        )}
        {pending && <span className="absolute -right-1 -top-1 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">Nueva</span>}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => camRef.current?.click()}><Camera className="size-4" /> Tomar foto</Button>
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => fileRef.current?.click()}><ImagePlus className="size-4" /> Subir</Button>
          {(pending || current) && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { if (pending) { onPick(null); setPreview(null); } else onRemove?.(); }} aria-label="Quitar foto">
              <Trash2 className="size-4" /> {pending ? "Descartar" : "Quitar"}
            </Button>
          )}
        </div>
        <p className="text-xs text-ink-2">{busy ? "Procesando…" : "JPG, PNG o WebP. Se guarda reducida; es solo de referencia."}</p>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
