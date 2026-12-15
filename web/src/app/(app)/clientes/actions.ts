"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { createCustomer, saveCustomerPhone, updateCustomer } from "@/server/customers";
import type { CustomerInput } from "@/domain/customers";

/** Crea un cliente y lo devuelve ({ id, name, docId }); también lo usa `CustomerQuickCreate` del POS. */
export async function createCustomerAction(input: CustomerInput) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const r = await createCustomer(u, input);
    revalidatePath("/", "layout"); // igual que las demás acciones: refresca listado, ficha y POS
    return r;
  });
}

export async function updateCustomerAction(id: number, input: CustomerInput) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const r = await updateCustomer(u, id, input);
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
