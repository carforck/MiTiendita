"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Grid3x3, Trash2 } from "lucide-react";
import { Button, Input, Label } from "@/components/ui";
import { toast } from "@/components/toast";
import { PIN_MAX, PIN_MIN } from "@/domain/pin";
import { clearPinAction, setPinAction } from "./actions";

const digits = (v: string) => v.replace(/\D/g, "").slice(0, PIN_MAX);

/** Crear, cambiar o quitar el PIN con el que se quita la pausa de la caja. */
export function PinForm({ hasPin, noPassword }: { hasPin: boolean; noPassword?: boolean }) {
  const router = useRouter();
  const [show, setShow] = useState(false);
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = e.currentTarget;
        const password = String(new FormData(f).get("pinPassword") ?? "");
        if (pin !== confirm) return setErr("La confirmación no coincide con el PIN.");
        setErr(null);
        start(async () => {
          const r = await toast.promise(setPinAction(password, pin), {
            loading: hasPin ? "Cambiando el PIN…" : "Creando el PIN…",
            success: (d) => ({ message: d.replaced ? "PIN cambiado" : "PIN creado", detail: "Úsalo para quitar la pausa de la caja" }),
            error: () => null,
          });
          if (r.ok) { f.reset(); setPin(""); setConfirm(""); router.refresh(); } else setErr(r.message);
        });
      }}
    >
      <p className="text-sm text-ink-2">
        {hasPin ? "Tienes un PIN. Con él quitas la pausa de la caja sin escribir la contraseña." : `Crea un PIN de ${PIN_MIN} a ${PIN_MAX} dígitos para quitar la pausa de la caja más rápido.`}
      </p>
      <fieldset disabled={pending} className="space-y-3 disabled:opacity-60">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="pin">{hasPin ? "Nuevo PIN" : "PIN"}</Label>
            <Input id="pin" name="pin" type={show ? "text" : "password"} inputMode="numeric" autoComplete="off" pattern="[0-9]*"
              minLength={PIN_MIN} maxLength={PIN_MAX} required value={pin} onChange={(e) => setPin(digits(e.target.value))} className="tabular tracking-[0.3em]" />
          </div>
          <div>
            <Label htmlFor="pinConfirm">Confirmar PIN</Label>
            <Input id="pinConfirm" name="pinConfirm" type={show ? "text" : "password"} inputMode="numeric" autoComplete="off" pattern="[0-9]*"
              minLength={PIN_MIN} maxLength={PIN_MAX} required value={confirm} onChange={(e) => setConfirm(digits(e.target.value))} className="tabular tracking-[0.3em]" />
          </div>
        </div>
        {!noPassword && (
          <div>
            <Label htmlFor="pinPassword">Tu contraseña</Label>
            <Input id="pinPassword" name="pinPassword" type={show ? "text" : "password"} autoComplete="current-password" required />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" pending={pending} pendingText="Guardando…" disabled={pin.length < PIN_MIN}><Grid3x3 className="size-4" /> {hasPin ? "Cambiar PIN" : "Crear PIN"}</Button>
          <button type="button" onClick={() => setShow((v) => !v)} className="flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {show ? "Ocultar" : "Mostrar"}
          </button>
          {hasPin && (
            <button type="button" className="ml-auto flex items-center gap-1.5 text-sm text-danger"
              onClick={() => start(async () => {
                const r = await toast.promise(clearPinAction(), { loading: "Quitando el PIN…", success: () => ({ message: "PIN quitado", detail: "La pausa pedirá tu contraseña" }) });
                if (r.ok) router.refresh();
              })}>
              <Trash2 className="size-4" /> Quitar PIN
            </button>
          )}
        </div>
      </fieldset>
      {err && <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
    </form>
  );
}
