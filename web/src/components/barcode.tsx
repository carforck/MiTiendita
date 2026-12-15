"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, Flashlight, X } from "lucide-react";
import { Button, Input } from "@/components/ui";

// Formatos de tienda. Se leen las BARRAS (o los módulos del QR), no los números impresos debajo.
// Se excluyen UPC-E e ITF: con el código inclinado dan lecturas falsas.
const FORMATS = ["ean_13", "ean_8", "upc_a", "code_128", "qr_code"] as const;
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

/** Pitido corto de confirmación (sin archivos de audio). Un solo AudioContext: iOS limita cuántos se crean. */
let audio: AudioContext | null = null;
export function beep(ok = true) {
  try {
    const ctx = (audio ??= new AudioContext());
    if (ctx.state === "suspended") void ctx.resume();
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = ok ? 1250 : 320;
    g.gain.value = 0.08;
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + (ok ? 0.08 : 0.25));
    navigator.vibrate?.(ok ? 40 : [60, 40, 60]);
  } catch {}
}

type Precision = "rapida" | "segura";
const PREC_KEY = "mt-scan-precision";

/**
 * Lector con la cámara del dispositivo (trasera por defecto). Requiere contexto seguro:
 * localhost o HTTPS. Lee en TODO el cuadro de la cámara (la línea recorre de arriba abajo para indicarlo),
 * con resolución alta, enfoque continuo, linterna y zoom si el equipo los tiene.
 * Precisión "segura": exige dos lecturas iguales seguidas (evita lecturas falsas con poca luz).
 * Un código que `accept` rechaza no se pierde: se puede tocar para usarlo y, si se sigue leyendo
 * igual (3 lecturas), se entrega solo; el llamador decide qué hacer con él.
 */
export function CameraScanner({ onDetected, onClose, title = "Escanear código", accept }: {
  onDetected: (code: string) => void; onClose: () => void; title?: string;
  /** Si devuelve un texto, el código se rechaza con ese aviso y la cámara sigue leyendo. */
  accept?: (code: string) => string | null;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const done = useRef(onDetected);
  const check = useRef(accept);
  useEffect(() => { done.current = onDetected; check.current = accept; }, [onDetected, accept]);
  const [reject, setReject] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [precision, setPrecision] = useState<Precision>(() => (typeof localStorage !== "undefined" && localStorage.getItem(PREC_KEY) === "segura" ? "segura" : "rapida"));
  const prec = useRef(precision);
  useEffect(() => { prec.current = precision; localStorage.setItem(PREC_KEY, precision); }, [precision]);
  const [track, setTrack] = useState<MediaStreamTrack | null>(null);
  const [caps, setCaps] = useState<{ torch?: boolean; zoom?: { min: number; max: number; step: number } }>({});
  const [torch, setTorch] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [seen, setSeen] = useState<string | null>(null);
  const finished = useRef(false);
  // Entrega el código una sola vez (la cámara, el toque o el campo manual pueden llegar casi juntos)
  const finish = (code: string) => {
    if (finished.current) return;
    finished.current = true;
    done.current(code);
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError("La cámara solo funciona con HTTPS. Desde el celular o la tablet abre la app por https://…:3443 (npm run lan:https).");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
        });
        if (stopped) return stream.getTracks().forEach((t) => t.stop());
        const t = stream.getVideoTracks()[0];
        // Enfoque continuo si el equipo lo permite (mejor lectura de cerca)
        const c = (t.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean; zoom?: { min: number; max: number; step: number }; focusMode?: string[] };
        if (c.focusMode?.includes("continuous")) await t.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
        setTrack(t);
        setCaps({ torch: !!c.torch, zoom: c.zoom && c.zoom.max > c.zoom.min ? c.zoom : undefined });
        video.current!.srcObject = stream;
        await video.current!.play();
        const detector = await makeDetector();
        let last = "", times = 0;
        // Códigos de barras inclinados: algunos cuadros se leen girados (los QR no lo necesitan)
        const angles = [0, 22, 0, -22, 0, 45, 0, -45];
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        let frame = 0;
        const source = (deg: number): HTMLVideoElement | HTMLCanvasElement => {
          const v = video.current!;
          if (!deg || !v.videoWidth) return v;
          const k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
          const w = v.videoWidth * k, h = v.videoHeight * k, r = (deg * Math.PI) / 180;
          canvas.width = Math.ceil(Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)));
          canvas.height = Math.ceil(Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r)));
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(r);
          ctx.drawImage(v, -w / 2, -h / 2, w, h);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          return canvas;
        };
        const tick = async () => {
          if (stopped) return;
          try {
            const hits = await (detector.detect as (s: HTMLVideoElement | HTMLCanvasElement) => Promise<{ rawValue: string }[]>)(source(angles[frame++ % angles.length]));
            if (stopped || finished.current) return; // se cerró mientras se analizaba el cuadro
            const code = hits.find((h) => h.rawValue?.trim())?.rawValue.trim();
            if (code) {
              times = code === last ? times + 1 : 1;
              last = code;
              setSeen(code);
              const why = check.current?.(code) ?? null;
              if (!why && (prec.current === "rapida" || times >= 2)) { beep(); stopped = true; finish(code); return; }
              if (why && times >= 3) { stopped = true; finish(code); return; } // leído igual varias veces: es real, aunque no esté registrado
              if (why && times === 1) { beep(false); setReject(why); }
              if (!why) setReject(null);
            }
          } catch {}
          timer = setTimeout(tick, 70);
        };
        tick();
      } catch (e) {
        const name = (e as { name?: string })?.name;
        setError(name === "NotAllowedError" ? "Permiso de cámara denegado. Actívalo en el navegador." : name === "NotFoundError" ? "Este dispositivo no tiene cámara disponible." : "No se pudo abrir la cámara.");
      }
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const apply = (c: MediaTrackConstraintSet) => track?.applyConstraints({ advanced: [c] }).catch(() => {});

  // En un portal: fuera del <form> que lo abre (formularios anidados no son válidos) y de cualquier contenedor con transform
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal aria-label={title} className="relative w-full max-w-md overflow-hidden rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px]">
        <div className="flex items-center justify-between px-5 pt-4">
          <h2 className="flex items-center gap-2 font-semibold"><Camera className="size-4" /> {title}</h2>
          <button type="button" onClick={onClose} className="rounded-full bg-surface-2 p-1.5 text-ink-2" aria-label="Cerrar"><X className="size-4" /></button>
        </div>
        <div className="relative mx-5 mt-4 aspect-[3/4] overflow-hidden rounded-2xl bg-black sm:aspect-[4/3]">
          <video ref={video} playsInline muted className="size-full object-cover" />
          {!error && (
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              {/* Esquinas: todo el cuadro sirve para leer */}
              {["left-3 top-3 border-l-[3px] border-t-[3px] rounded-tl-xl", "right-3 top-3 border-r-[3px] border-t-[3px] rounded-tr-xl", "bottom-3 left-3 border-b-[3px] border-l-[3px] rounded-bl-xl", "bottom-3 right-3 border-b-[3px] border-r-[3px] rounded-br-xl"].map((c) => (
                <span key={c} className={`absolute size-9 border-white/95 ${c}`} />
              ))}
              {/* Línea que barre de arriba abajo */}
              <span className="scan-sweep absolute inset-x-4 h-0.5 rounded-full bg-[#ff3b30] shadow-[0_0_14px_3px_rgb(255_59_48/0.55)]" />
            </div>
          )}
          {/* Último código leído: tocarlo lo usa de inmediato (sin esperar la confirmación) */}
          {!error && seen && (
            <button type="button" onClick={() => { beep(); finish(seen); }}
              className={`absolute inset-x-0 bottom-3 mx-auto w-fit max-w-[90%] rounded-full px-3 py-1.5 text-center text-xs font-medium text-white shadow ${reject ? "bg-[#ff3b30]" : "bg-black/70"}`}>
              {reject ?? <>{precision === "segura" ? "Confirmando " : "Leído "}<span className="tabular">{seen}</span></>} · <u>Usar este código</u>
            </button>
          )}
          {error && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">{error}</div>}
          {!error && (caps.torch || caps.zoom) && (
            <div className="absolute right-3 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2">
              {caps.torch && (
                <button type="button" onClick={() => { const v = !torch; setTorch(v); apply({ torch: v } as MediaTrackConstraintSet); }} aria-pressed={torch} aria-label="Linterna"
                  className={`grid size-10 place-items-center rounded-full ${torch ? "bg-white text-ink" : "bg-black/50 text-white"}`}><Flashlight className="size-5" /></button>
              )}
            </div>
          )}
        </div>
        {!error && caps.zoom && (
          <label className="mx-5 mt-3 flex items-center gap-3 text-xs text-ink-2">
            Zoom
            <input type="range" min={caps.zoom.min} max={Math.min(caps.zoom.max, 5)} step={caps.zoom.step || 0.1} value={zoom}
              onChange={(e) => { const z = Number(e.target.value); setZoom(z); apply({ zoom: z } as MediaTrackConstraintSet); }} className="flex-1 accent-[var(--accent)]" aria-label="Zoom de la cámara" />
            <span className="tabular w-8 text-right">{zoom.toFixed(1)}×</span>
          </label>
        )}
        <div className="mx-5 mt-3 flex items-center justify-between gap-3 text-xs text-ink-2">
          <span>Precisión</span>
          <div className="inline-grid grid-cols-2 rounded-lg bg-black/[0.05] p-0.5" role="radiogroup" aria-label="Precisión del lector">
            {([["rapida", "Rápida"], ["segura", "Segura (2 lecturas)"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={precision === k} onClick={() => setPrecision(k)}
                className={`rounded-md px-2.5 py-1 font-medium ${precision === k ? "bg-surface text-ink shadow-sm" : ""}`}>{l}</button>
            ))}
          </div>
        </div>
        <form className="flex gap-2 p-5" onSubmit={(e) => { e.preventDefault(); if (manual.trim()) finish(manual.trim()); }}>
          <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="…o escribe el código" inputMode="numeric" aria-label="Código manual" />
          <Button type="submit" variant="secondary">Usar</Button>
        </form>
      </div>
    </div>,
    document.body,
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
