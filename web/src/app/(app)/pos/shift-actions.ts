"use server";
import { headers } from "next/headers";
import { authDisabled, requireAction } from "@/server/auth";
import { run, BizError } from "@/server/errors";
import { clientIp, LOCKED_MESSAGE, loginLimiter } from "@/server/rate-limit";
import { checkOwnPassword, shiftSummary } from "@/server/shift";

export async function shiftSummaryAction() {
  return run(async () => shiftSummary(await requireAction("cash.operate")));
}

/** Quitar la pausa: pide la contraseña de quien está en la caja (mismo límite de intentos que el login). */
export async function unlockAction(password: string) {
  return run(async () => {
    const u = await requireAction();
    if (authDisabled) return { ok: true };
    const ip = clientIp(await headers());
    if (!loginLimiter.attempt(u.email, ip).allowed) throw new BizError("locked", LOCKED_MESSAGE);
    if (!(await checkOwnPassword(u, password))) throw new BizError("invalid", "Contraseña incorrecta.");
    loginLimiter.success(u.email, ip);
    return { ok: true };
  });
}
