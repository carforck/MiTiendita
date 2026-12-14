"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { createUser, resetPassword, updateUser } from "@/server/users";

export async function createUserAction(input: { name: string; email: string; role: string; password: string }) {
  return run(async () => {
    const u = await requireAction("user.manage");
    const r = await createUser(u, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function updateUserAction(id: number, input: { name: string; email: string; role: string; active: boolean }) {
  return run(async () => {
    const u = await requireAction("user.manage");
    const r = await updateUser(u, id, input);
    revalidatePath("/", "layout");
    return r;
  });
}

export async function resetPasswordAction(id: number, password: string) {
  return run(async () => {
    const u = await requireAction("user.manage");
    const r = await resetPassword(u, id, password);
    revalidatePath("/", "layout");
    return r;
  });
}
