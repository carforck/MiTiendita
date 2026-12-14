import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ScanBarcode, Store, Wallet, ClipboardCheck } from "lucide-react";
import { authDisabled, currentUser, demoLogin } from "@/server/auth";
import { Lottie } from "@/components/lottie";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };

async function RedirectIfLoggedIn() {
  if (await currentUser()) redirect("/");
  return null;
}

const STEPS = [
  { icon: ScanBarcode, label: "Escanea" },
  { icon: Wallet, label: "Cobra" },
  { icon: ClipboardCheck, label: "Cuadra la caja" },
];

/** Íconos animados (LottieFiles, licencia Lottie Simple) alrededor del logo. */
const LOTTIES = [
  { src: "/lottie/canasta.json", tile: "bg-[#ffcc00]/15", tilt: "-rotate-6 translate-y-2", delay: 0, zoom: "scale-[1.35]" },
  { src: "/lottie/lacteos.json", tile: "bg-[#007aff]/10", tilt: "", delay: 150, zoom: "scale-110" },
  null,
  { src: "/lottie/pan.json", tile: "bg-[#ff9500]/12", tilt: "", delay: 300, zoom: "scale-110" },
  { src: "/lottie/cafe.json", tile: "bg-[#af52de]/10", tilt: "rotate-6 translate-y-2", delay: 450, zoom: "scale-[1.9]" },
];

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh bg-bg lg:grid-cols-[1.15fr_1fr]">
      <Suspense><RedirectIfLoggedIn /></Suspense>

      {/* Izquierda: el proceso de venta en un market */}
      <section className="relative h-56 overflow-hidden sm:h-72 lg:sticky lg:top-0 lg:m-3 lg:h-[calc(100dvh-1.5rem)] lg:rounded-[32px]" aria-label="Video: proceso de compra en un market">
        <video
          className="absolute inset-0 size-full object-cover"
          src="/video/market-venta.mp4" poster="/video/market-venta.jpg"
          autoPlay muted loop playsInline preload="metadata" aria-hidden
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-8 lg:p-10">
          <p className="text-[13px] font-medium uppercase tracking-[0.14em] text-white/70">MiTiendita · punto de venta</p>
          <h2 className="mt-1 text-2xl font-semibold leading-tight tracking-tight sm:text-3xl lg:text-[40px]">Del estante a la caja,<br className="hidden sm:block" /> todo en orden.</h2>
          <ul className="mt-4 hidden flex-wrap gap-2 sm:flex">
            {STEPS.map(({ icon: I, label }, i) => (
              <li key={label} className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-sm backdrop-blur-md">
                <span className="tabular grid size-5 place-items-center rounded-full bg-white text-[11px] font-semibold text-black">{i + 1}</span>
                <I className="size-4" aria-hidden /> {label}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[11px] text-white/50">Video: Mixkit (licencia libre)</p>
        </div>
      </section>

      {/* Derecha: acceso */}
      <section className="flex items-start justify-center px-5 py-8 sm:items-center sm:px-8 lg:py-12">
        <div className="w-full max-w-sm">
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="mb-5 flex items-end gap-2" aria-hidden>
              {LOTTIES.map((l, i) =>
                l ? (
                  <span key={l.src} className={`login-float grid size-14 place-items-center overflow-hidden rounded-[18px] ${l.tile} ${l.tilt}`} style={{ animationDelay: `${i * 0.35}s` }}>
                    <Lottie src={l.src} delay={l.delay} className={`size-12 ${l.zoom}`} />
                  </span>
                ) : (
                  <span key="logo" className="login-pop relative grid size-[72px] place-items-center rounded-[22px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] text-white shadow-xl shadow-[#34c759]/35">
                    <Store className="size-9" strokeWidth={2} />
                    <span className="absolute -bottom-2 -right-3 grid size-9 place-items-center rounded-full bg-white shadow-md ring-1 ring-black/5">
                      <Lottie src="/lottie/carrito.json" className="size-7" />
                    </span>
                  </span>
                ),
              )}
            </div>
            <h1 className="text-[28px] font-semibold tracking-tight">MiTiendita</h1>
            <p className="mt-1 text-sm text-ink-2">Tu market de barrio, ordenado. Inicia sesión.</p>
          </div>
          <LoginForm demo={demoLogin || authDisabled} />
        </div>
      </section>
    </main>
  );
}
