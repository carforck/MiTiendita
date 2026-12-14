"use client";
import { useEffect, useRef } from "react";
import { Store } from "lucide-react";
import { Lottie } from "@/components/lottie";

/**
 * Cinta de íconos animados (LottieFiles, licencia Lottie Simple) que se desplaza en horizontal;
 * el que pasa por el centro crece, como un carrusel.
 */
const ICONS = [
  { key: "canasta", src: "/lottie/canasta.json", tile: "bg-[#ffcc00]/15", zoom: "scale-[1.35]" },
  { key: "lacteos", src: "/lottie/lacteos.json", tile: "bg-[#007aff]/10", zoom: "scale-110" },
  { key: "logo", src: null, tile: "", zoom: "" },
  { key: "pan", src: "/lottie/pan.json", tile: "bg-[#ff9500]/12", zoom: "scale-110" },
  { key: "cafe", src: "/lottie/cafe.json", tile: "bg-[#af52de]/10", zoom: "scale-[1.9]" },
  // El carrito entra una vez (cuadros 0-16) y luego se queda en su sitio llenándose de cajas.
  { key: "carrito", src: "/lottie/carrito.json", tile: "bg-[#34c759]/12", zoom: "scale-100", loop: [18, 104] as [number, number] },
];

export function IconMarquee() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const tick = () => {
      const el = box.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const mid = r.left + r.width / 2;
        const reach = r.width * 0.32;
        el.querySelectorAll<HTMLElement>("[data-tile]").forEach((t) => {
          const b = t.getBoundingClientRect();
          const d = Math.min(Math.abs(b.left + b.width / 2 - mid) / reach, 1);
          const k = 1 - d * d; // 1 en el centro, 0 lejos
          t.style.scale = String(1 + 0.38 * k);
          t.style.zIndex = String(Math.round(k * 10));
          t.style.boxShadow = k > 0.05 ? `0 ${8 * k}px ${22 * k}px rgb(0 0 0 / ${0.12 * k})` : "";
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const row = (copy: number) =>
    ICONS.map((i, k) =>
      i.src ? (
        <span key={`${copy}-${i.key}`} data-tile className={`grid size-12 shrink-0 place-items-center overflow-hidden rounded-[16px] bg-white/60 ring-1 ring-black/5 backdrop-blur sm:size-14 sm:rounded-[18px] ${i.tile}`}>
          <Lottie src={i.src} delay={k * 120} loopSegment={i.loop} className={`size-11 sm:size-12 ${i.zoom}`} />
        </span>
      ) : (
        <span key={`${copy}-${i.key}`} data-tile className="grid size-12 shrink-0 place-items-center rounded-[16px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] text-white shadow-lg shadow-[#34c759]/30 sm:size-14 sm:rounded-[18px]">
          <Store className="size-6 sm:size-7" strokeWidth={2} />
        </span>
      ),
    );
  return (
    <div ref={box} className="marquee-mask relative overflow-hidden py-2 sm:py-3" aria-hidden>
      <div className="marquee-track flex w-max items-center gap-4 hover:[animation-play-state:paused]">
        <div className="flex items-center gap-4">{row(0)}</div>
        <div className="flex items-center gap-4">{row(1)}</div>
      </div>
    </div>
  );
}
