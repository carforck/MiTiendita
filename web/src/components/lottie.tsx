"use client";
import { useEffect, useRef } from "react";
import clsx from "clsx";

/**
 * Animación Lottie (JSON en /public/lottie). Carga el reproductor liviano solo en el navegador.
 * Con "reducir movimiento" activo en el sistema queda quieta en un cuadro representativo.
 */
export function Lottie({ src, className, speed = 1, delay = 0, loopSegment }: {
  src: string; className?: string; speed?: number; delay?: number;
  /** Reproduce la animación completa una vez (p. ej. la entrada) y luego repite solo estos cuadros. */
  loopSegment?: [number, number];
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let anim: { destroy(): void } | null = null;
    let cancelled = false;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seg = loopSegment ? ([loopSegment[0], loopSegment[1]] as [number, number]) : null;
    const t = setTimeout(async () => {
      // Si el reproductor no carga (sin red o al salir de la página) queda sin animación, sin error suelto
      const mod = await import("lottie-web/build/player/lottie_light").catch(() => null);
      if (!mod || cancelled || !box.current) return;
      const lottie = mod.default;
      const a = lottie.loadAnimation({ container: box.current, renderer: "svg", loop: !reduce && !seg, autoplay: !reduce, path: src, rendererSettings: { preserveAspectRatio: "xMidYMid meet" } });
      a.setSpeed(speed);
      if (seg && !reduce) a.addEventListener("complete", () => { a.loop = true; a.playSegments(seg, true); });
      if (reduce) a.addEventListener("DOMLoaded", () => a.goToAndStop(Math.floor(a.totalFrames * 0.6), true));
      anim = a;
    }, delay);
    return () => { cancelled = true; clearTimeout(t); anim?.destroy(); };
  }, [src, speed, delay, loopSegment?.[0], loopSegment?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className={clsx("pointer-events-none", className)} aria-hidden />;
}
