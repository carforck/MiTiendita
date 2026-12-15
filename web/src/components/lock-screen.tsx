"use client";
/**
 * Pausa de caja: cubre toda la app hasta que quien está en el turno ponga su contraseña.
 * Sobrevive a recargar la página (queda en localStorage) y aplica en todas las pestañas abiertas.
 * "Cambiar de usuario" cierra la sesión para que entre otra persona.
 */
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Eye, EyeOff, Lock, LogOut, Store } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { unlockAction } from "@/app/(app)/pos/shift-actions";
import { Clock } from "./clock";

const KEY = "mt-paused";

export function pauseScreen() {
  try { localStorage.setItem(KEY, "1"); } catch {}
  window.dispatchEvent(new Event("mt:pause"));
}

export function LockScreen({ name, noPassword }: { name: string; noPassword?: boolean }) {
  const [paused, setPaused] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => { try { setPaused(localStorage.getItem(KEY) === "1"); } catch {} };
    sync();
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) sync(); };
    window.addEventListener("mt:pause", sync);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener("mt:pause", sync); window.removeEventListener("storage", onStorage); };
  }, []);
  useEffect(() => { if (paused) setTimeout(() => input.current?.focus(), 50); }, [paused]);

  // En pausa nada de la app de atrás recibe teclas (pistola, F9, Enter) ni foco: todo lo demás queda inerte.
  useEffect(() => {
    if (!paused) return;
    const inside = (t: EventTarget | null) => !!(t instanceof Node && root.current?.contains(t));
    const block = (e: Event) => { if (!inside(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); } };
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

  if (!paused) return null;
  const resume = () => { try { localStorage.removeItem(KEY); } catch {} setPaused(false); setError(null); };

  return createPortal(
    <div ref={root} role="dialog" aria-modal aria-labelledby="lock-title" data-no-swipe
      className="fixed inset-0 z-[100] grid place-items-center bg-[#0b1f12]/80 p-6 text-white backdrop-blur-2xl">
      <form
        className="w-full max-w-sm text-center"
        onSubmit={(e) => {
          e.preventDefault();
          const pwd = String(new FormData(e.currentTarget).get("password") ?? "");
          start(async () => {
            const r = await unlockAction(pwd);
            if (r.ok) resume(); else { setError(r.message); input.current?.select(); }
          });
        }}
      >
        <div className="mx-auto grid size-16 place-items-center rounded-[20px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] shadow-lg"><Store className="size-8" /></div>
        <Clock variant="hero" className="mt-6 !text-center [&_*]:!text-white" />
        <h1 id="lock-title" className="mt-4 flex items-center justify-center gap-2 text-xl font-semibold"><Lock className="size-5" /> Caja en pausa</h1>
        <p className="mt-1 text-sm text-white/75">Turno de {name}. Para continuar, escribe tu contraseña.</p>

        {noPassword ? (
          <button type="button" onClick={resume} className="mt-6 h-12 w-full rounded-xl bg-white font-semibold text-[#1a8f3c]">Continuar (modo prueba)</button>
        ) : (
          <>
            <div className="relative mt-6">
              <input ref={input} name="password" type={show ? "text" : "password"} autoComplete="current-password" required aria-label="Contraseña"
                className="h-12 w-full rounded-xl border border-white/25 bg-white/10 px-4 pr-11 text-center text-white outline-none placeholder:text-white/50 focus:border-white/60" placeholder="Contraseña" />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/70" aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {error && <p role="alert" className="mt-2 text-sm text-[#ffb4ab]">{error}</p>}
            <button disabled={pending} className="mt-3 h-12 w-full rounded-xl bg-white font-semibold text-[#1a8f3c] disabled:opacity-60">{pending ? "Verificando…" : "Continuar"}</button>
          </>
        )}
      </form>
      <form action={async () => { resume(); await logoutAction(); }} className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))]">
        <button className="inline-flex items-center gap-2 text-sm text-white/75 hover:text-white"><LogOut className="size-4" /> Cambiar de usuario</button>
      </form>
    </div>,
    document.body,
  );
}
