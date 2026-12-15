"use server";
import { currentSessionId, requireAction } from "@/server/auth";
import { run } from "@/server/errors";
import { changeOwnPassword } from "@/server/profile";

export async function changeOwnPasswordAction(current: string, next: string) {
  return run(async () => {
    const u = await requireAction();
    return changeOwnPassword(u, current, next, await currentSessionId());
  });
}
