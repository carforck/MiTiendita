"use server";
import { headers } from "next/headers";
import { authDisabled, currentSessionId, requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { changeOwnPassword } from "@/server/profile";
import { clientIp, LOCKED_MESSAGE, loginLimiter } from "@/server/rate-limit";
import { checkOwnPassword } from "@/server/shift";
import { checkOwnPin, clearOwnPin, hasPin, setOwnPin } from "@/server/users";

export async function changeOwnPasswordAction(current: string, next: string) {
  return run(async () => {
    const u = await requireAction();
    return changeOwnPassword(u, current, next, await currentSessionId());
  });
}

/** Crear o cambiar el PIN de desbloqueo (pide la contraseña, salvo en modo prueba sin contraseñas). */
export async function setPinAction(password: string, pin: string) {
  return run(async () => {
    const u = await requireAction();
    return setOwnPin(u, password, pin, authDisabled);
  });
}

export async function clearPinAction() {
  return run(async () => {
    const u = await requireAction();
    await clearOwnPin(u);
  });
}

/** La pantalla de pausa pregunta si pedir PIN o contraseña. */
export async function lockInfoAction() {
  return run(async () => {
    const u = await requireAction();
    return { hasPin: await hasPin(u.id) };
  });
}

/**
 * Quitar la pausa con el PIN o con la contraseña de quien está en la caja.
 * El PIN tiene su propio contador de intentos (claves "pin:…", aparte de las del login): 5 fallos por cuenta en 15 min.
 * La contraseña sigue usando el mismo contador que el login.
 */
export async function unlockAction(secret: string, mode: "pin" | "password") {
  return run(async () => {
    const u = await requireAction();
    if (authDisabled) return { ok: true };
    const ip = clientIp(await headers());
    if (mode === "pin") {
      const key = `pin:${u.email}`, ipKey = `pin:${ip}`;
      const c = loginLimiter.attempt(key, ipKey);
      if (!c.allowed) {
        const min = Math.max(1, Math.ceil(c.retryAfterMs / 60_000));
        throw new BizError("locked", `Demasiados intentos con el PIN. Espera ${min} min o entra con tu contraseña.`, { retryAfterMs: c.retryAfterMs });
      }
      if (!(await checkOwnPin(u, String(secret ?? "")))) {
        const left = loginLimiter.check(key, ipKey);
        throw new BizError(left.allowed ? "invalid" : "locked", left.allowed ? "PIN incorrecto." : "PIN incorrecto. Llegaste al límite de intentos: espera unos minutos o entra con tu contraseña.");
      }
      loginLimiter.success(key, ipKey);
      return { ok: true };
    }
    if (!loginLimiter.attempt(u.email, ip).allowed) throw new BizError("locked", LOCKED_MESSAGE);
    if (!(await checkOwnPassword(u, String(secret ?? "")))) throw new BizError("invalid", "Contraseña incorrecta.");
    loginLimiter.success(u.email, ip);
    return { ok: true };
  });
}
