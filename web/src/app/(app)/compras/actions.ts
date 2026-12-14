"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { createPurchase, createSupplier, updateSupplier, type PurchaseInput } from "@/server/purchases";
import type { SupplierInput } from "@/domain/purchases";

// Cada acción revalida permisos: son alcanzables por POST directo.

export async function createPurchaseAction(input: PurchaseInput) {
  return run(async () => {
    const u = await requireAction("purchase.manage");
    const r = await createPurchase(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function createSupplierAction(input: SupplierInput) {
  return run(async () => {
    const u = await requireAction("purchase.manage");
    const r = await createSupplier(u, input);
    revalidatePath("/compras", "layout");
    return r;
  });
}

export async function updateSupplierAction(id: number, input: SupplierInput) {
  return run(async () => {
    const u = await requireAction("purchase.manage");
    const r = await updateSupplier(u, id, input);
    revalidatePath("/compras", "layout");
    return r;
  });
}
