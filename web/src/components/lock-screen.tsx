"use client";
/**
 * Pausa de caja: cubre toda la app hasta que quien está en el turno ponga su PIN (teclado numérico grande)
 * o su contraseña si no tiene PIN. Sobrevive a recargar la página (queda en localStorage) y aplica en todas las pestañas.
 * Se activa a mano («Pausar») o sola tras AUTO_LOCK_MINUTES sin actividad en Vender o Caja.
 * "Cambiar de usuario" cierra la sesión y lleva a /login para que entre otra persona.
 */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Check, Delete, Eye, EyeOff, Lock, LogOut, Store } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { lockInfoAction, unlockAction } from "@/app/(app)/perfil/actions";
import { AUTO_LOCK_MINUTES, PIN_MAX, PIN_MIN } from "@/domain/pin";
import { Clock } from "./clock";

const KEY = "mt-paused";
/** Solo en desarrollo: acorta el bloqueo por inactividad para probarlo (ms). */
const DEV_AUTOLOCK_KEY = "mt-autolock-ms";

/** Pausa la caja. Acepta usarse directo como onClick (el evento cuenta como pausa manual). */
export function pauseScreen(reason?: "auto" | unknown) {
  try { localStorage.setItem(KEY, reason === "auto" ? "auto" : "1"); } catch {}
  window.dispatchEvent(new Event("mt:pause"));
}

function autoLockMs(): number {
  if (process.env.NODE_ENV !== "production") {
    try { const v = Number(localStorage.getItem(DEV_AUTOLOCK_KEY)); if (v > 0) return v; } catch {}
  }
  return AUTO_LOCK_MINUTES * 60_000;
}

/** Bloqueo automático: tras N minutos sin tocar nada en Vender o Caja, pausa la caja. */
function useAutoLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let last = Date.now();
    const bump = () => { last = Date.now(); };
    const events = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
    for (const e of events) window.addEventListener(e, bump, { capture: true, passive: true });
    const ms = autoLockMs();
    const t = setInterval(() => { if (Date.now() - last >= ms) pauseScreen("auto"); }, Math.min(1000, ms / 2));
    return () => {
      clearInterval(t);
      for (const e of events) window.removeEventListener(e, bump, { capture: true });
    };
  }, [enabled]);
}

export function LockScreen({ name, noPassword, demoPin }: { name: string; noPassword?: boolean; demoPin?: string }) {
  const [paused, setPaused] = useState<false | "manual" | "auto">(false);
  const [mode, setMode] = useState<"pin" | "password" | null>(null); // null = consultando si tiene PIN
  const [hasPin, setHasPin] = useState(false);
  const [pin, setPin] = useState("");
  const pressRef = useRef<((k: string) => void) | null>(null);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => {
    const sync = () => {
      try { const v = localStorage.getItem(KEY); setPaused(v ? (v === "auto" ? "auto" : "manual") : false); } catch {}
    };
    sync();
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) sync(); };
    window.addEventListener("mt:pause", sync);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("mt:pause", sync); window.removeEventListener("storage", onStorage); };
  }, []);

  useAutoLock(!paused && /^\/(pos|caja)(\/|$)/.test(path));

  // Al pausar: ¿PIN o contraseña?
  useEffect(() => {
    if (!paused || noPassword) return;
    let alive = true;
    void lockInfoAction().then((r) => {
      if (!alive) return;
      const p = r.ok && r.data.hasPin;
      setHasPin(p);
      setMode(p ? "pin" : "password");
    });
    return () => { alive = false; };
  }, [paused, noPassword]);
  useEffect(() => { if (paused && mode) setTimeout(() => input.current?.focus(), 50); }, [paused, mode]);

  // En pausa nada de la app de atrás recibe teclas (pistola, F9, Enter) ni foco: todo lo demás queda inerte.
  useEffect(() => {
    if (!paused) return;
    const inside = (t: EventTarget | null) => !!(t instanceof Node && root.current?.contains(t));
    const block = (e: Event) => {
      if (inside(e.target)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      // Si el foco quedó fuera (p. ej. en <body>), las teclas del PIN igual cuentan: se pasan al teclado de la pausa
      if (e.type === "keydown") {
        const k = (e as KeyboardEvent).key;
        const key = /^\d$/.test(k) ? k : k === "Backspace" ? "⌫" : k === "Enter" ? "ok" : null;
        if (key && pressRef.current) pressRef.current(key);
        input.current?.focus();
      }
    };
    const keepFocus = (e: FocusEvent) => { if (!inside(e.target)) input.current?.focus(); };
    for (const t of ["keydown", "keypress", "keyup", "paste"]) window.addEventListener(t, block, true);
    window.addEventListener("focusin", keepFocus, true);
    const others = [...document.body.children].filter((el) => el !== root.current && !(el as HTMLElement).inert) as HTMLElement[];
    others.forEach((el) => { el.inert = true; });
    (document.activeElement as HTMLElement | null)?.blur?.();
    return () => {
      for (const t of ["keydown", "keypress", "keyup", "paste"]) window.removeEventListener(t, block, true);
      window.removeEventListener("focusin", keepFocus, true);
      others.forEach((el) => { el.inert = false; });
    };
  }, [paused]);

  const resume = useCallback(() => {
    try { localStorage.removeItem(KEY); } catch {}
    setPaused(false); setError(null); setPin(""); setMode(null);
  }, []);

  const tryUnlock = (secret: string, how: "pin" | "password") => {
    start(async () => {
      const r = await unlockAction(secret, how);
      if (r.ok) return resume();
      setError(r.message);
      dots.current?.animate([{ translate: "0" }, { translate: "-12px" }, { translate: "10px" }, { translate: "-6px" }, { translate: "0" }], { duration: 360, easing: "ease-in-out" });
      if (how === "pin") setPin(""); else input.current?.select();
      input.current?.focus();
    });
  };
  const submitPin = (v = pin) => { if (v.length >= PIN_MIN && !pending) tryUnlock(v, "pin"); };
  const press = (k: string) => {
    if (pending) return;
    setError(null);
    if (k === "⌫") return setPin((p) => p.slice(0, -1));
    if (k === "ok") return submitPin();
    setPin((p) => (p.length < PIN_MAX ? p + k : p));
  };

  // eslint-disable-next-line react-hooks/refs -- se lee solo en eventos
  pressRef.current = mode === "pin" ? press : null;

  if (!paused) return null;

  return createPortal(
    <div ref={root} role="dialog" aria-modal aria-labelledby="lock-title" data-no-swipe
      className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-[#0b1f12]/80 p-6 text-white backdrop-blur-2xl">
      <div className="w-full max-w-sm pb-16 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-[18px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] shadow-lg [@media(max-height:700px)]:hidden"><Store className="size-7" /></div>
        <Clock variant="hero" className="mt-4 !text-center [&_*]:!text-white [@media(max-height:700px)]:hidden" />
        <h1 id="lock-title" className="mt-3 flex items-center justify-center gap-2 text-xl font-semibold"><Lock className="size-5" /> Caja en pausa</h1>
        <p className="mt-1 text-sm text-white/75">
          {paused === "auto" ? "Se pausó sola por inactividad. " : ""}Turno de {name}.{" "}
          {noPassword ? "" : mode === "pin" ? "Escribe tu PIN para continuar." : mode === "password" ? "Escribe tu contraseña para continuar." : ""}
        </p>
        {demoPin && !noPassword && (
          <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[13px] ring-1 ring-white/25" data-testid="demo-pin">
            Demo · PIN <span className="tabular font-semibold tracking-[0.2em]">{demoPin}</span>
          </p>
        )}

        {noPassword ? (
          <button type="button" onClick={resume} className="mt-6 h-12 w-full rounded-xl bg-white font-semibold text-[#1a8f3c]">Continuar (modo prueba)</button>
        ) : mode === null ? (
          <p className="mt-8 text-sm text-white/60">Cargando…</p>
        ) : mode === "pin" ? (
          <form onSubmit={(e) => { e.preventDefault(); submitPin(); }} className="mt-5">
            {/* Campo real (oculto) para el teclado físico; en táctil no abre el teclado del sistema */}
            <input ref={input} value={pin} inputMode="none" autoComplete="off" aria-label="PIN" type="password"
              onChange={(e) => { setError(null); setPin(e.target.value.replace(/\D/g, "").slice(0, PIN_MAX)); }}
              className="sr-only" />
            <div ref={dots} className="flex h-6 items-center justify-center gap-3" aria-hidden data-testid="pin-dots">
              {Array.from({ length: Math.max(PIN_MIN, pin.length) }, (_, i) => (
                <span key={i} className={clsx("size-3.5 rounded-full border-2 border-white/80 transition", i < pin.length && "bg-white")} />
              ))}
            </div>
            <p role="alert" className="mt-2 min-h-5 text-sm text-[#ffb4ab]">{error}</p>
            <div className="mx-auto mt-2 grid max-w-[300px] grid-cols-3 gap-4">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "ok"].map((k) => (
                <button key={k} type="button" onClick={() => press(k)} onPointerDown={(e) => e.preventDefault()}
                  disabled={pending || (k === "ok" && pin.length < PIN_MIN)}
                  aria-label={k === "⌫" ? "Borrar" : k === "ok" ? "Desbloquear" : k}
                  className={clsx(
                    "tabular mx-auto grid size-[76px] place-items-center rounded-full text-[30px] font-light transition active:scale-95 disabled:opacity-40 [@media(max-height:700px)]:size-16",
                    k === "ok" ? "bg-white text-[#1a8f3c]" : k === "⌫" ? "text-white/85 hover:bg-white/10" : "bg-white/15 hover:bg-white/25 active:bg-white/35",
                  )}>
                  {k === "⌫" ? <Delete className="size-7" strokeWidth={1.6} /> : k === "ok" ? (pending ? <span className="size-6 animate-spin rounded-full border-2 border-[#1a8f3c] border-t-transparent" /> : <Check className="size-8" strokeWidth={2.4} />) : k}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { setMode("password"); setError(null); setPin(""); }} className="mt-5 text-sm text-white/75 underline-offset-4 hover:text-white hover:underline">Usar contraseña</button>
          </form>
        ) : (
          <form
            className="mt-6"
            onSubmit={(e) => { e.preventDefault(); tryUnlock(String(new FormData(e.currentTarget).get("password") ?? ""), "password"); }}
          >
            <div className="relative">
              <input ref={input} name="password" type={show ? "text" : "password"} autoComplete="current-password" required aria-label="Contraseña"
                className="h-12 w-full rounded-xl border border-white/25 bg-white/10 px-4 pr-11 text-center text-white outline-none placeholder:text-white/50 focus:border-white/60" placeholder="Contraseña" />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/70" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {error && <p role="alert" className="mt-2 text-sm text-[#ffb4ab]">{error}</p>}
            <button disabled={pending} className="mt-3 h-12 w-full rounded-xl bg-white font-semibold text-[#1a8f3c] disabled:opacity-60">{pending ? "Verificando…" : "Continuar"}</button>
            {hasPin && <button type="button" onClick={() => { setMode("pin"); setError(null); }} className="mt-4 text-sm text-white/75 underline-offset-4 hover:text-white hover:underline">Usar PIN</button>}
          </form>
        )}
      </div>
      <form action={async () => { resume(); await logoutAction(); }} className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2">
        <button className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white/85 hover:bg-white/20 hover:text-white"><LogOut className="size-4" /> Cambiar de usuario</button>
      </form>
    </div>,
    document.body,
  );
}
