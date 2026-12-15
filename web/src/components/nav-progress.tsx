"use client";
import { useEffect, useState } from "react";

/**
 * Barra fina arriba mientras cambia de página. La arranca `onRouterTransitionStart` (src/instrumentation-client.ts)
 * y termina cuando la dirección del navegador ya es la nueva (Next la cambia al mostrar la página o su esqueleto).
 * Solo aparece si la navegación tarda más de un instante, para no parpadear en las rápidas.
 */
export function NavProgress() {
  const [state, setState] = useState<"idle" | "run" | "done">("idle");
  useEffect(() => {
    let poll: ReturnType<typeof setInterval> | undefined;
    let delay: ReturnType<typeof setTimeout> | undefined;
    let hide: ReturnType<typeof setTimeout> | undefined;
    const clear = () => { clearInterval(poll); clearTimeout(delay); clearTimeout(hide); };
    const onStart = (e: Event) => {
      const { url } = (e as CustomEvent<{ url: string }>).detail;
      const target = new URL(url, location.href);
      const same = (u: URL) => u.pathname === location.pathname && u.search === location.search;
      if (same(target)) return;
      clear();
      const started = Date.now();
      delay = setTimeout(() => setState("run"), 150);
      poll = setInterval(() => {
        // Llegó (o se fue a otro lado / se canceló): cerrar
        if (same(target) || Date.now() - started > 15000) {
          clear();
          setState((s) => (s === "idle" ? "idle" : "done"));
          hide = setTimeout(() => setState("idle"), 350);
        }
      }, 80);
    };
    window.addEventListener("mt:nav-start", onStart);
    return () => { clear(); window.removeEventListener("mt:nav-start", onStart); };
  }, []);
  if (state === "idle") return null;
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 top-0 z-[80] h-[3px]" role="progressbar" aria-label="Cargando página" aria-busy={state === "run"}>
      <div className={state === "run" ? "nav-progress h-full bg-accent shadow-[0_0_8px_var(--accent)]" : "h-full w-full bg-accent opacity-0 transition-[width,opacity] duration-300"} />
    </div>
  );
}
