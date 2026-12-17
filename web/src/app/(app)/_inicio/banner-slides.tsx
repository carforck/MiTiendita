"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image, { type StaticImageData } from "next/image";
import clsx from "clsx";

const INTERVAL = 5500;
const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => { const m = matchMedia(reducedQuery); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

/**
 * Fotos del banner del Inicio como diapositivas: fundido cada 5,5 s, puntos que se pueden tocar,
 * deslizar con el dedo, pausa con el mouse encima o con el foco dentro, y sin autoavance si el
 * usuario pidió reducir el movimiento. Solo la primera foto se precarga; cada una de las demás se
 * monta cuando le falta un paso para aparecer. El contenido (saludo e islas) queda fijo encima.
 */
export function BannerSlides({ slides, children }: { slides: { src: StaticImageData; alt: string; position?: string; shade?: boolean }[]; children: React.ReactNode }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [mounted, setMounted] = useState(1); // cuántas fotos ya están montadas (en orden)
  const reduced = useSyncExternalStore(subscribeReduced, () => matchMedia(reducedQuery).matches, () => true);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides.length;

  const go = (i: number) => { const next = (i + n) % n; setMounted((m) => Math.max(m, Math.min(n, next + 2))); setIdx(next); };

  // La segunda foto se monta cuando la página ya cargó, para no competir con la primera
  useEffect(() => {
    if (n < 2) return;
    const t = setTimeout(() => setMounted((m) => Math.max(m, 2)), 1500);
    return () => clearTimeout(t);
  }, [n]);

  useEffect(() => {
    if (reduced || paused || n < 2) return;
    const t = setTimeout(() => go(idx + 1), INTERVAL);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- go solo depende de n
  }, [idx, paused, reduced, n]);

  return (
    <section data-testid="hero-banner" data-no-swipe aria-roledescription="carrusel" aria-label="Bienvenida"
      className="relative isolate overflow-hidden rounded-[24px] bg-[#2a2420] text-white shadow-lg shadow-black/10"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false); }}
      onTouchStart={(e) => {
        // Las islas se deslizan solas: el gesto sobre ellas no cambia la foto
        if ((e.target as HTMLElement).closest("nav")) { touch.current = null; return; }
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const s = touch.current; touch.current = null;
        if (!s || n < 2) return;
        const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) go(idx + (dx < 0 ? 1 : -1));
      }}>
      {slides.slice(0, mounted).map((s, i) => (
        <Image key={i} src={s.src} alt={i === idx ? s.alt : ""} aria-hidden={i !== idx} fill preload={i === 0} placeholder={i === 0 ? "blur" : "empty"}
          sizes="(min-width: 1280px) 1150px, (min-width: 768px) 75vw, 100vw"
          className={clsx("-z-20 object-cover transition-opacity duration-1000 ease-out motion-reduce:transition-none", i === 0 && "banner-zoom", i === idx ? "opacity-100" : "opacity-0")}
          style={{ objectPosition: s.position ?? "50% 50%" }} />
      ))}
      {/* Fotos con zonas muy claras detrás del saludo: un refuerzo de sombra solo mientras están visibles */}
      {slides.map((s, i) => s.shade && (
        <div key={`shade-${i}`} aria-hidden className={clsx("absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_90%_at_0%_0%,rgb(0_0_0/0.35),transparent_80%)] transition-opacity duration-1000 motion-reduce:transition-none", i === idx ? "opacity-100" : "opacity-0")} />
      ))}
      {/* Sombra solo donde hay texto: arriba a la izquierda (saludo), la franja de abajo (islas); la hora
          lleva su propia cápsula. El resto de la foto queda luminosa. */}
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(0_0_0/0.5),rgb(0_0_0/0.18)_28%,transparent_45%)]" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(0_0_0/0.66),rgb(0_0_0/0.45)_34%,transparent_62%)] md:hidden" />
      <div aria-hidden className="absolute inset-0 -z-10 hidden bg-[radial-gradient(ellipse_60%_105%_at_0%_0%,rgb(0_0_0/0.72),rgb(0_0_0/0.48)_48%,transparent_85%)] md:block" />

      {children}

      {n > 1 && (
        <div className="absolute inset-x-0 bottom-2 flex justify-center gap-1">
          {slides.map((s, i) => (
            <button key={i} type="button" onClick={() => go(i)} aria-label={`Foto ${i + 1} de ${n}`} aria-current={i === idx ? "true" : undefined}
              className="grid h-4 w-5 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white">
              <span className={clsx("block h-1.5 rounded-full transition-all", i === idx ? "w-4 bg-white" : "w-1.5 bg-white/50")} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
