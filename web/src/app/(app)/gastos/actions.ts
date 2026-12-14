"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { createExpense, reviewExpense } from "@/server/expenses";
import { toCents } from "@/domain/money";
import type { ExpenseKind, PaidFrom } from "@/domain/expenses";

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};

/**
 * Registra un gasto o pago a proveedor. Llega como FormData para poder adjuntar el soporte ("photo",
 * ya reducido en el navegador). Revalida permisos: las acciones son alcanzables por POST directo.
 */
export async function createExpenseAction(fd: FormData) {
  return run(async () => {
    const u = await requireAction("expense.create");
    const photo = fd.get("photo");
    let image: Buffer | null = null;
    if (photo instanceof File && photo.size > 0) image = Buffer.from(await photo.arrayBuffer());
    const supplierId = str(fd, "supplierId");
    const r = await createExpense(u, {
      kind: str(fd, "kind") as ExpenseKind,
      category: str(fd, "category") || null,
      description: str(fd, "description"),
      amount: toCents(str(fd, "amount")) ?? -1,
      paidFrom: str(fd, "paidFrom") as PaidFrom,
      supplierId: supplierId ? Number(supplierId) : null,
      supplierName: str(fd, "supplierName") || null,
      invoiceRef: str(fd, "invoiceRef") || null,
    }, image);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function reviewExpenseAction(id: number, decision: "approve" | "reject", note: string) {
  return run(async () => {
    const u = await requireAction("expense.review");
    if (!Number.isInteger(id) || id <= 0) throw new BizError("invalid", "Gasto no válido.");
    const r = await reviewExpense(u, id, decision, note);
    revalidatePath("/", "layout");
    return r;
  });
}
