import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart3, Boxes, Smartphone, Store, Wallet } from "lucide-react";
import { authDisabled, currentUser, demoLogin } from "@/server/auth";
import { Lottie } from "@/components/lottie";
import { LoginForm } from "./login-form";
import { IconMarquee } from "./icon-marquee";

export const metadata = { title: "Iniciar sesión" };

async function RedirectIfLoggedIn() {
  if (await currentUser()) redirect("/");
  return null;
}

const BENEFITS = [
  { icon: Wallet, text: "Caja, gastos y cierres por turno que cuadran" },
  { icon: Boxes, text: "Inventario y kardex al día, con alertas de stock" },
  { icon: BarChart3, text: "Ventas y márgenes del día, la semana o el mes" },
  { icon: Smartphone, text: "En el celular, la tablet o el computador" },
];

function Brand({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="login-pop relative grid size-10 place-items-center rounded-[13px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] text-white shadow-lg shadow-[#34c759]/30">
        <Store className="size-5" strokeWidth={2.2} />
        <span className="absolute -bottom-1 -right-1.5 grid size-5 place-items-center rounded-full bg-white shadow ring-1 ring-black/5">
          <Lottie src="/lottie/carrito.json" className="size-4" />
        </span>
      </span>
      <span className={light ? "text-white" : ""}>
        <span className="block text-[17px] font-semibold leading-none tracking-tight">MiTiendita</span>
        <span className={`block text-[11px] ${light ? "text-white/70" : "text-ink-2"}`}>Punto de venta para tu negocio</span>
      </span>
    </div>
  );
}

/** Acceso en una sola pantalla: video y propuesta de valor a la izquierda, formulario a la derecha. */
export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-bg lg:grid lg:h-dvh lg:grid-cols-[1.25fr_1fr]">
      {/* Fondo vivo del lado del formulario: luces que derivan + trama de puntos */}
      <div className="login-aurora pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <Suspense><RedirectIfLoggedIn /></Suspense>

      {/* Video + mensaje comercial */}
      <section className="relative h-36 shrink-0 overflow-hidden min-[380px]:h-48 sm:h-64 lg:h-auto" aria-label="MiTiendita en una tienda de barrio">
        <video className="absolute inset-0 size-full object-cover" src="/video/market-venta.mp4" poster="/video/market-venta.jpg" autoPlay muted loop playsInline preload="metadata" aria-hidden />
        <div className="absolute inset-0 bg-[linear-gradient(100deg,rgba(6,24,16,0.92)_0%,rgba(6,24,16,0.7)_45%,rgba(6,24,16,0.3)_100%)]" />
        {/* Fusión con el fondo del formulario: a la derecha en escritorio, abajo en celular */}
        <div className="login-fade-x absolute inset-y-0 right-0 hidden w-[28%] lg:block" aria-hidden />
        <div className="login-fade-y absolute inset-x-0 bottom-0 h-20 lg:hidden" aria-hidden />
        <div className="relative flex h-full flex-col justify-end p-5 pb-8 text-white sm:p-7 sm:pb-10 lg:justify-between lg:p-10 lg:pr-[14%]">
          <div className="absolute left-5 top-4 sm:left-7 sm:top-6 lg:static"><Brand light /></div>
          <div className="grid items-end gap-8 lg:grid-cols-[1fr_auto]">
            <div className="max-w-xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7ee2a0] max-[379px]:hidden lg:text-xs">Software para tiendas, minimercados y markets</p>
              <h2 className="mt-2 text-[22px] font-semibold leading-[1.1] tracking-tight sm:text-3xl lg:text-[44px]">Formaliza tu tienda<br className="hidden sm:block" /> sin complicarte.</h2>
              <p className="mt-3 hidden max-w-md text-[15px] leading-relaxed text-white/80 lg:block">Ventas, inventario y caja en un solo lugar. Deja el cuaderno y sabe cada día cuánto vendiste, cuánto ganaste y qué te falta.</p>
              <ul className="mt-6 hidden gap-2.5 lg:grid">
                {BENEFITS.map(({ icon: I, text }) => (
                  <li key={text} className="flex items-center gap-3 text-sm text-white/90">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15"><I className="size-4 text-[#7ee2a0]" aria-hidden /></span>{text}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-6 hidden text-[11px] text-white/45 lg:block">Video: Mixkit (licencia libre)</p>
        </div>
      </section>

      {/* Acceso */}
      <section className="relative flex flex-1 flex-col px-5 pb-4 pt-1 sm:px-8 sm:pb-6 lg:-ml-16 lg:py-8">
        <div className="m-auto w-full max-w-[380px]">
          <div className="-mt-2 mb-1 sm:mb-3"><IconMarquee /></div>
          <h1 className="text-[24px] font-semibold leading-tight tracking-tight sm:text-[26px]">Ingresa a tu tienda</h1>
          <p className="mb-4 mt-0.5 text-sm text-ink-2 max-[379px]:sr-only sm:mb-5">Usa el correo y la contraseña que te dio el administrador.</p>
          <LoginForm demo={demoLogin || authDisabled} />
        </div>
        <p className="mx-auto mt-6 max-w-[380px] text-center text-[11px] leading-relaxed text-ink-3">
          Al ingresar aceptas los <Link href="/legal/terminos" className="underline hover:text-ink-2">Términos de uso</Link> y la{" "}
          <Link href="/legal/privacidad" className="underline hover:text-ink-2">Política de tratamiento de datos personales</Link> (Ley 1581 de 2012).
          <br />© 2026 MiTiendita · Desarrollado por{" "}
          <a href="https://vanttagetech.com/" target="_blank" rel="noopener noreferrer" className="font-medium text-ink-2 hover:text-ink hover:underline">VanttageTech</a>
        </p>
      </section>
    </main>
  );
}
