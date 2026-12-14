"use client";
import { useActionState, useState, useTransition } from "react";
import { Eye, EyeOff, KeyRound, ShieldCheck, ShoppingCart, Truck } from "lucide-react";
import clsx from "clsx";
import { demoLoginAction, loginAction, passwordHelpAction } from "@/app/actions";
import { Button, Card, Input, Label } from "@/components/ui";
import { Sheet } from "@/components/sheet";

const ROLES = [
  { role: "admin", label: "Administrador", short: "Admin", hint: "Audita todo: resumen, caja, gastos, usuarios", icon: ShieldCheck, tile: "from-[#7d7aff] to-[#5856d6]" },
  { role: "cajero", label: "Cajero", short: "Cajero", hint: "Vende, cobra y cuadra su turno", icon: ShoppingCart, tile: "from-[#4cd964] to-[#1fa045]" },
  { role: "comprador", label: "Comprador", short: "Comprador", hint: "Productos, compras e inventario", icon: Truck, tile: "from-[#5ac8fa] to-[#30b0c7]" },
] as const;

export function LoginForm({ demo }: { demo: boolean }) {
  const [state, action, pending] = useActionState(loginAction, null);
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  return (
    <>
      <Card className="border-white/60 bg-white/70 p-5 shadow-xl shadow-black/[0.06] backdrop-blur-xl sm:p-6">
        <form action={action} className="space-y-4">
          <div>
            <Label htmlFor="email">Correo</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required autoFocus placeholder="tu@correo.com" />
          </div>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="password">Contraseña</Label>
              <button type="button" onClick={() => setHelp(true)} className="text-[13px] font-medium text-accent hover:underline">¿Olvidaste tu contraseña?</button>
            </div>
            <div className="relative">
              <Input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="pr-11" />
              <button
                type="button" onClick={() => setShow((s) => !s)}
                className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink-2 hover:bg-line/50 hover:text-ink"
                aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={show}
              >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          {state?.error && <p role="alert" className="text-sm text-danger">{state.error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</Button>
        </form>
      </Card>

      {demo && <DemoAccess />}
      {help && <PasswordHelp onClose={() => setHelp(false)} />}
    </>
  );
}

function DemoAccess() {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const go = (role: string) => { setWhich(role); setError(null); start(async () => { const r = await demoLoginAction(role); if (r?.error) setError(r.error); }); };
  return (
    <section className="mt-4" aria-labelledby="demo-title">
      <div className="mb-2 flex items-center gap-3">
        <span className="h-px flex-1 bg-line" />
        <h2 id="demo-title" className="text-[12px] font-medium uppercase tracking-wider text-ink-2">Probar sin contraseña</h2>
        <span className="h-px flex-1 bg-line" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {ROLES.map(({ role, label, short, hint, icon: I, tile }) => (
          <button
            key={role} type="button" disabled={pending} onClick={() => go(role)} title={hint} aria-label={`Entrar como ${label}: ${hint}`}
            className={clsx("group flex flex-col items-center gap-1.5 rounded-2xl bg-white/70 px-2 py-3 backdrop-blur-md text-center ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-md hover:ring-accent active:scale-[0.98] disabled:opacity-60", pending && which === role && "ring-2 ring-accent")}
          >
            <span className={`grid size-10 place-items-center rounded-xl bg-gradient-to-b text-white shadow-sm transition group-hover:scale-105 ${tile}`}><I className="size-5" aria-hidden /></span>
            <span className="text-[13px] font-medium leading-tight">{pending && which === role ? "Entrando…" : short}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <p className="mt-2 text-center text-[11px] text-ink-3">Acceso de demostración con datos de prueba.</p>
    </section>
  );
}

function PasswordHelp({ onClose }: { onClose: () => void }) {
  const [state, action, pending] = useActionState(passwordHelpAction, null);
  return (
    <Sheet title="¿Olvidaste tu contraseña?" onClose={onClose}>
      {state?.sent ? (
        <div className="space-y-4 text-sm">
          <p className="flex gap-3 rounded-xl bg-ok/10 p-3 text-ink"><KeyRound className="mt-0.5 size-4 shrink-0 text-ok" />Listo. Si el correo pertenece a una cuenta activa, el administrador verá tu solicitud y te dará una contraseña nueva.</p>
          <Button className="w-full" onClick={onClose}>Entendido</Button>
        </div>
      ) : (
        <form action={action} className="space-y-4">
          <p className="text-sm text-ink-2">Escribe el correo de tu cuenta. Le avisamos al administrador de la tienda para que la restablezca desde Usuarios.</p>
          <div>
            <Label htmlFor="help-email">Correo</Label>
            <Input id="help-email" name="email" type="email" required autoFocus placeholder="tu@correo.com" />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Enviando…" : "Avisar al administrador"}</Button>
        </form>
      )}
    </Sheet>
  );
}
