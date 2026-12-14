"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { saveMethod, type MethodInput } from "@/server/methods";

export async function saveMethodAction(id: number | null, input: MethodInput) {
  return run(async () => {
    const u = await requireAction("settings.manage");
    const r = await saveMethod(u, id, input);
    revalidatePath("/metodos-pago");
    revalidatePath("/pos");
    return r;
  });
}
