"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { removeMethodQr, saveMethod, saveMethodQr, type MethodInput } from "@/server/methods";
import { methodQrUrl } from "@/lib/images";

export async function saveMethodAction(id: number | null, input: MethodInput) {
  return run(async () => {
    const u = await requireAction("settings.manage");
    const r = await saveMethod(u, id, input);
    revalidatePath("/metodos-pago");
    revalidatePath("/pos");
    return r;
  });
}

/** Sube o reemplaza el QR de cobro (FormData "qr"). El navegador ya lo reduce antes de enviarlo. */
export async function uploadMethodQrAction(id: number, form: FormData) {
  return run(async () => {
    const u = await requireAction("settings.manage");
    const file = form.get("qr");
    if (!(file instanceof File)) throw new BizError("imagen_vacia", "No llegó ninguna imagen.");
    const r = await saveMethodQr(u, id, Buffer.from(await file.arrayBuffer()));
    revalidatePath("/metodos-pago");
    revalidatePath("/pos");
    return { qrUrl: methodQrUrl(id, r.qrAt) };
  });
}

export async function removeMethodQrAction(id: number) {
  return run(async () => {
    const u = await requireAction("settings.manage");
    await removeMethodQr(u, id);
    revalidatePath("/metodos-pago");
    revalidatePath("/pos");
    return { qrUrl: null };
  });
}
