"use client";
import { useState, useTransition } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { Button, Input, Label } from "@/components/ui";
import { changeOwnPasswordAction } from "./actions";
import { toast } from "@/components/toast";

export function PasswordForm({ disabled }: { disabled?: boolean }) {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const f = e.currentTarget;
        const fd = new FormData(f);
        const current = String(fd.get("current") ?? "");
        const next = String(fd.get("next") ?? "");
        if (next !== String(fd.get("confirm") ?? "")) return setMsg({ ok: false, text: "La confirmación no coincide con la nueva contraseña." });
        setMsg(null);
        start(async () => {
          // El error queda escrito bajo el formulario; el aviso cuenta el avance y el éxito
          const r = await toast.promise(changeOwnPasswordAction(current, next), {
            loading: "Cambiando contraseña…",
            success: (d) => ({ message: "Contraseña actualizada", detail: d.otherSessionsClosed ? `Se cerró la sesión en ${d.otherSessionsClosed} ${d.otherSessionsClosed === 1 ? "otro dispositivo" : "otros dispositivos"}` : "La próxima vez entra con la nueva" }),
            error: () => null,
          });
          if (r.ok) f.reset();
          else setMsg({ ok: false, text: r.message });
        });
      }}
    >
      <fieldset disabled={disabled || pending} className="space-y-3 disabled:opacity-60">
        <div>
          <Label htmlFor="current">Contraseña actual</Label>
          <Input id="current" name="current" type={show ? "text" : "password"} autoComplete="current-password" required />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="next">Nueva contraseña</Label>
            <Input id="next" name="next" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} required />
          </div>
          <div>
            <Label htmlFor="confirm">Confirmar nueva</Label>
            <Input id="confirm" name="confirm" type={show ? "text" : "password"} autoComplete="new-password" required />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" pending={pending} pendingText="Cambiando…"><KeyRound className="size-4" /> Cambiar contraseña</Button>
          <button type="button" onClick={() => setShow((v) => !v)} className="flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {show ? "Ocultar" : "Mostrar"}
          </button>
        </div>
      </fieldset>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "text-sm text-ok" : "rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger"}>{msg.text}</p>}
    </form>
  );
}
