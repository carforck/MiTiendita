"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import { Button, Input } from "@/components/ui";

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"] as const;
type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** BarcodeDetector nativo (Chrome/Android) o, si no existe, el de WebAssembly servido desde /zxing. */
async function makeDetector(): Promise<Detector> {
  const Native = (globalThis as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (Native) {
    const supported = await Native.getSupportedFormats();
    if (supported.includes("ean_13")) return new Native({ formats: FORMATS.filter((f) => supported.includes(f)) });
  }
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? `/zxing/${path}` : prefix + path) } });
  return new BarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector;
}

/** Pitido corto de confirmación (sin archivos de audio). */
export function beep(ok = true) {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = ok ? 1250 : 320;
    g.gain.value = 0.08;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
    navigator.vibrate?.(ok ? 40 : [60, 40, 60]);
  } catch {}
}

/**
 * Lector con la cámara del dispositivo (trasera por defecto). Requiere contexto seguro:
 * localhost o HTTPS. Desde una tablet por http://IP-local el navegador bloquea la cámara.
 */
export function CameraScanner({ onDetected, onClose, title = "Escanear código" }: { onDetected: (code: string) => void; onClose: () => void; title?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError("La cámara solo funciona en localhost o con HTTPS. Desde una tablet en la red local abre la app por HTTPS.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        await video.current!.play();
        const detector = await makeDetector();
        const tick = async () => {
          if (stopped) return;
          try {
            const [hit] = await detector.detect(video.current!);
            if (hit?.rawValue) { beep(); stopped = true; onDetected(hit.rawValue.trim()); return; }
          } catch {}
          timer = setTimeout(tick, 180);
        };
        tick();
      } catch (e) {
        const name = (e as { name?: string })?.name;
        setError(name === "NotAllowedError" ? "Permiso de cámara denegado. Actívalo en el navegador." : name === "NotFoundError" ? "Este dispositivo no tiene cámara disponible." : "No se pudo abrir la cámara.");
      }
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onDetected]);

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-label={title} className="relative w-full max-w-md overflow-hidden rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px]">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="flex items-center gap-2 font-semibold"><Camera className="size-4" /> {title}</h2>
          <button onClick={onClose} className="rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        </div>
        <div className="relative m-5 aspect-[4/3] overflow-hidden rounded-2xl bg-black">
          <video ref={video} playsInline muted className="size-full object-cover" />
          {!error && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="h-1/3 w-4/5 rounded-xl border-2 border-white/90 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" />
              <div className="absolute h-0.5 w-3/4 animate-pulse bg-[#ff3b30]" />
            </div>
          )}
          {error && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">{error}</div>}
        </div>
        <form className="flex gap-2 px-5 pb-5" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) onDetected(manual.trim()); }}>
          <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="…o escribe el código" inputMode="numeric" aria-label="Código manual" />
          <Button type="submit" variant="secondary">Usar</Button>
        </form>
      </div>
    </div>
  );
}

/**
 * Pistola lectora (se comporta como teclado): detecta ráfagas de teclas rápidas que terminan en Enter
 * aunque el foco no esté en un campo de texto. Los campos de texto manejan su propio Enter.
 */
export function useScannerGun(onScan: (code: string) => void, enabled = true) {
  const cb = useRef(onScan);
  useEffect(() => { cb.current = onScan; }, [onScan]);
  useEffect(() => {
    if (!enabled) return;
    let buf = "", last = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]")) return;
      const now = performance.now();
      if (now - last > 80) buf = "";
      last = now;
      if (e.key === "Enter") {
        if (buf.length >= 4) { e.preventDefault(); cb.current(buf); }
        buf = "";
      } else if (e.key.length === 1) buf += e.key;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
