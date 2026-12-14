"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { login, loginAsRole, logout, requestPasswordHelp, requireAction, setDevRole } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { clientIp, helpLimiter, LOCKED_MESSAGE, loginLimiter } from "@/server/rate-limit";
import { checkout, createReturn, voidSale, adjustStock, type CheckoutInput, type ReturnInput } from "@/server/sales";
import { cashInOut, closeCash, openCash } from "@/server/cash";
import { toCents } from "@/domain/money";

export async function loginAction(_: unknown, fd: FormData) {
  const email = String(fd.get("email") ?? "");
  const ip = clientIp(await headers());
  // Reserva el intento antes de bcrypt; si está bloqueado no se consulta la BD
  if (!loginLimiter.attempt(email, ip).allowed) return { error: LOCKED_MESSAGE };
  const u = await login(email, String(fd.get("password") ?? ""));
  if (!u) return { error: "Correo o contraseña incorrectos." };
  loginLimiter.success(email, ip);
  redirect(u.role === "cajero" ? "/pos" : "/");
}

/** Botones "Entrar como…" del login (DEMO_LOGIN=true o modo prueba local). */
export async function demoLoginAction(role: string) {
  const r = await run(() => loginAsRole(role));
  if (!r.ok) return { error: r.message };
  redirect(role === "cajero" ? "/pos" : role === "comprador" ? "/productos" : "/");
}

/**
 * "¿Olvidaste tu contraseña?": no hay correo saliente, así que se deja la solicitud en Auditoría
 * para que el admin la restablezca en Usuarios. La respuesta es siempre la misma (no revela si el correo existe).
 */
export async function passwordHelpAction(_: unknown, fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 120);
  const ip = clientIp(await headers());
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) && helpLimiter.attempt(email, ip).allowed) {
    await requestPasswordHelp(email);
  }
  return { sent: true };
}

export async function devRoleAction(role: string) {
  await setDevRole(role);
  redirect(role === "cajero" ? "/pos" : role === "comprador" ? "/productos" : "/");
}

export async function logoutAction() {
  await logout();
  redirect("/login");
}

export async function checkoutAction(input: CheckoutInput) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const r = await checkout(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function voidSaleAction(saleId: number, reason: string) {
  return run(async () => {
    const u = await requireAction("sale.void");
    const r = await voidSale(u, saleId, reason);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function returnAction(input: ReturnInput) {
  return run(async () => {
    const u = await requireAction("return.create");
    const r = await createReturn(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function openCashAction(amount: string, fund?: string) {
  return run(async () => {
    const u = await requireAction("cash.operate");
    const c = toCents(amount);
    if (c === null) throw new BizError("invalid", "Monto no válido.");
    // Fondo aparte opcional: vacío = sin fondo
    const f = fund && fund.trim() ? toCents(fund) : 0;
    if (f === null) throw new BizError("invalid", "El fondo aparte no es válido.");
    await openCash(u, c, f);
    revalidatePath("/", "layout");
  });
}

export async function cashMoveAction(type: "cash_in" | "cash_out", amount: string, note: string) {
  return run(async () => {
    const u = await requireAction("cash.operate");
    await cashInOut(u, type, toCents(amount) ?? -1, note);
    revalidatePath("/", "layout");
  });
}

export async function closeCashAction(counted: string, notes: string, fundCounted?: string | null) {
  return run(async () => {
    const u = await requireAction("cash.operate");
    const fc = fundCounted === undefined || fundCounted === null ? undefined : (toCents(fundCounted) ?? -1);
    const r = await closeCash(u, toCents(counted) ?? -1, notes, fc);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function adjustStockAction(productId: number, delta: number, reason: string) {
  return run(async () => {
    const u = await requireAction("stock.adjust");
    const r = await adjustStock(u, productId, delta, reason);
    revalidatePath("/", "layout");
    return r;
  });
}
