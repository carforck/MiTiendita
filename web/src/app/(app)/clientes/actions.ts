"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { createCustomer, saveCustomerPhone, updateCustomer } from "@/server/customers";
import type { CustomerInput } from "@/domain/customers";
import { registerCreditPayment, type CreditPaymentInput, type CreditTermsInput } from "@/server/credit";

/** Crea un cliente y lo devuelve ({ id, name, docId }); también lo usa `CustomerQuickCreate` del POS. */
export async function createCustomerAction(input: CustomerInput, credit?: CreditTermsInput | null) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const r = await createCustomer(u, input, credit);
    revalidatePath("/", "layout"); // igual que las demás acciones: refresca listado, ficha y POS
    return r;
  });
}

export async function updateCustomerAction(id: number, input: CustomerInput, credit?: CreditTermsInput | null) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const r = await updateCustomer(u, id, input, credit);
    if (r.changed) revalidatePath("/", "layout"); // igual que las demás acciones: refresca listado, ficha y POS
    return r;
  });
}

/** Celular (WhatsApp) del cliente para enviarle la factura; crea el cliente si era consumidor final. */
export async function saveCustomerPhoneAction(input: { customerId: number | null; name: string; phone: string }) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const r = await saveCustomerPhone(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}

/** Abono de fiado (efectivo al cajón del turno abierto de quien lo registra; datáfono o transferencia por fuera). */
export async function creditPaymentAction(input: CreditPaymentInput) {
  return run(async () => {
    const u = await requireAction("credit.collect");
    const r = await registerCreditPayment(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}
