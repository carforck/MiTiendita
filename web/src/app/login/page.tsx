import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/server/auth";
import { Store } from "lucide-react";
import { IconTile } from "@/components/icons";
import { LoginForm } from "./login-form";

export const metadata = { title: "Iniciar sesión" };

async function RedirectIfLoggedIn() {
  if (await currentUser()) redirect("/");
  return null;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[radial-gradient(ellipse_at_top,rgb(52_199_89/0.12),transparent_60%)] p-6">
      <Suspense><RedirectIfLoggedIn /></Suspense>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-5 flex items-end gap-2" aria-hidden>
            <IconTile name="wheat" color="amber" className="-rotate-6" />
            <IconTile name="milk" color="blue" className="translate-y-1" />
            <span className="grid size-16 place-items-center rounded-[20px] bg-gradient-to-b from-[#4cd964] to-[#1fa045] text-white shadow-lg shadow-[#34c759]/30">
              <Store className="size-8" strokeWidth={2} />
            </span>
            <IconTile name="cup-soda" color="red" className="translate-y-1" />
            <IconTile name="croissant" color="orange" className="rotate-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">MiTiendita</h1>
          <p className="mt-1 text-sm text-ink-2">Tu market de barrio, ordenado. Inicia sesión.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
