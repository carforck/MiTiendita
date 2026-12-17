import Link from "next/link";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import { Clock } from "@/components/clock";
import { BannerSlides } from "./banner-slides";
/*
 * Fotos del banner (todas con la Licencia Unsplash, https://unsplash.com/license: uso comercial gratis y sin
 * atribución obligatoria). Recortadas a 1280×720 y pasadas a WebP (menos de 200 KB) en public/img/.
 * 1. Puesto de frutas en San Façon, Los Mártires (Bogotá), por Alexander Schimmeck (@alschim):
 *    https://unsplash.com/photos/market-stall-with-fresh-tropical-fruit-2zJhA9RSkys
 * 2. Pasillo de minimercado con estantes de productos empacados y neveras al fondo, por Franki Chamaki (@franki):
 *    https://unsplash.com/photos/grocery-store-aisle-with-stocked-shelves-ivfp_yxZuYQ
 * 3. Frutería "Bienvenidos · Jugos naturales" en Playa del Carmen (México), por Valérie Vaillancourt (@vsvaillancourt):
 *    https://unsplash.com/photos/a-fruit-stand-with-a-variety-of-fruits-on-display-ZJIVsh1bW1s
 * 4. Neveras de bebidas y góndolas de autoservicio, por Adiptalk (@adiptaagung_w). Recortada para dejar
 *    fuera el letrero de la cadena: https://unsplash.com/photos/a-grocery-store-filled-with-lots-of-food-and-drinks-ku-iy4fOVIQ
 * 5. Tienda de frutas y verduras, por Èric Teixidó (@teeixi22):
 *    https://unsplash.com/photos/a-store-with-a-variety-of-fruits-and-vegetables-WAaxW94vwsw
 * 6. Caja registradora de minimercado frente a la góndola de dulces, por Ty Feague (@tyfeague). Recortada y aclarada:
 *    https://unsplash.com/photos/a-store-filled-with-lots-of-different-types-of-food-WA6GcN5JEo4
 */
import fotoFrutas from "../../../../public/img/tienda-frutas-bogota.webp";
import fotoPasillo from "../../../../public/img/minimarket-pasillo.webp";
import fotoNeveras from "../../../../public/img/minimarket-neveras.webp";
import fotoCaja from "../../../../public/img/minimarket-caja.webp";
import fotoBienvenidos from "../../../../public/img/tienda-bienvenidos.webp";
import fotoFruteria from "../../../../public/img/tienda-fruteria.webp";

const SLIDES = [
  { src: fotoFrutas, alt: "Puesto de frutas tropicales en una plaza de mercado de Bogotá", position: "50% 55%" },
  { src: fotoPasillo, alt: "Pasillo de un minimercado con estantes llenos de productos", position: "50% 60%", shade: true },
  { src: fotoBienvenidos, alt: "Frutería de barrio con un letrero de bienvenida y jugos naturales", position: "50% 60%" },
  { src: fotoNeveras, alt: "Neveras de bebidas y góndolas de un autoservicio", position: "50% 40%" },
  { src: fotoFruteria, alt: "Estantes de madera con frutas y verduras", position: "50% 50%" },
  { src: fotoCaja, alt: "Caja registradora de un minimercado", position: "50% 55%", shade: true },
];

const TZ = "America/Bogota";
const hourFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: TZ });

/** "Buenos días / Buenas tardes / Buenas noches" según la hora de Colombia. */
export function greeting(now = new Date()) {
  const h = Number(hourFmt.format(now));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

/** "hace un momento", "hace 5 min", "hace 2 h", "hace 3 días". */
export function ago(d: Date, now = new Date()) {
  const min = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60000));
  if (min < 1) return "hace un momento";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const days = Math.round(h / 24);
  return `hace ${days} ${days === 1 ? "día" : "días"}`;
}

/**
 * Banner del Inicio: foto cálida de una tienda de barrio con el saludo, la fecha y la hora.
 * Abajo, sobre la foto, van las "islas" (cápsulas translúcidas tipo iOS) si se pasan.
 */
export function HomeBanner({ name, eyebrow, line, children }: { name: string; eyebrow?: string; line: string; children?: React.ReactNode }) {
  const shadow = "[text-shadow:0_1px_2px_rgb(0_0_0/0.5),0_2px_16px_rgb(0_0_0/0.45)]";
  return (
    <BannerSlides slides={SLIDES}>
      <div className={clsx("flex flex-col justify-between gap-5 p-5 pb-7 md:p-7 md:pb-8", children ? "min-h-[230px] md:min-h-[260px]" : "min-h-[180px] md:min-h-[200px]")}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className={clsx("min-w-0", shadow)}>
            {eyebrow && <p className="text-[13px] font-semibold uppercase tracking-wide text-white/85">{eyebrow}</p>}
            <h1 className="text-[28px] font-semibold leading-tight tracking-tight md:text-[34px]">{greeting()}, {name}</h1>
            <p className="text-[15px] text-white/90">{line}</p>
          </div>
          {/* La hora va en una cápsula translúcida, como las islas: se lee sobre cualquier foto */}
          <Clock variant="banner" className="w-fit shrink-0 rounded-2xl bg-black/50 px-3 py-1.5 ring-1 ring-white/15 backdrop-blur-xl sm:text-right" />
        </div>
        {children}
      </div>
    </BannerSlides>
  );
}

export type Island = { href: string; icon: LucideIcon; color: string; label: string; value: string; live?: boolean; title?: string };

/** Cápsulas de información tipo iOS: fondo translúcido con desenfoque, ícono de color y el dato. Se deslizan en el celular. */
export function Islands({ items }: { items: Island[] }) {
  return (
    <nav aria-label="De un vistazo" data-no-swipe className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] max-xl:[mask-image:linear-gradient(to_right,black_88%,transparent)] md:-mx-7 md:px-7 [&::-webkit-scrollbar]:hidden">
      <ul className="flex w-max snap-x gap-2">
        {items.map((it, i) => (
          <li key={it.label} className="island-in snap-start" style={{ animationDelay: `${120 + i * 70}ms` }}>
            <Link href={it.href} title={it.title ?? `${it.label}: ${it.value}`}
              className="flex items-center gap-2.5 rounded-full bg-black/55 py-1.5 pl-1.5 pr-4 shadow-[0_4px_16px_rgb(0_0_0/0.25)] ring-1 ring-white/15 backdrop-blur-xl backdrop-saturate-150 transition hover:bg-black/65 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-white">
              <span className="grid size-8 shrink-0 place-items-center rounded-full text-white shadow-sm" style={{ background: it.color }}><it.icon className="size-4" /></span>
              <span className="leading-tight">
                <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-medium text-white/80">
                  {it.live && <span className="size-1.5 rounded-full bg-[#34c759] shadow-[0_0_6px_#34c759]" />}{it.label}
                </span>
                <span className="tabular block max-w-[13rem] truncate text-[14px] font-semibold">{it.value}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
