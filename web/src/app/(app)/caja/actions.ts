"use server";
import { revalidatePath } from "next/cache";
import { requireAction } from "@/server/auth";
import { closeCash } from "@/server/cash";
import { run } from "@/server/errors";
import { sumDenominations, type DenominationCount } from "@/domain/cash";
import { toCents } from "@/domain/money";

/**
 * Cierre ciego: el cajero manda las piezas contadas por denominación (el total se calcula aquí),
 * el fondo aparte si lo hay, observaciones y, si la diferencia lo exige, la justificación.
 */
export async function closeShiftAction(input: {
  denominations: DenominationCount;
  fundCounted?: string | null;
  notes?: string;
  justification?: string | null;
}) {
  return run(async () => {
    const u = await requireAction("cash.operate");
    const den = input?.denominations ?? {};
    // La suma no confía en el cliente; si las piezas no son válidas, closeCash lo rechaza
    const counted = Object.values(den).every((n) => Number.isInteger(n) && n >= 0) ? sumDenominations(den) : -1;
    const fc = input.fundCounted === undefined || input.fundCounted === null ? undefined : (toCents(input.fundCounted) ?? -1);
    const r = await closeCash(u, counted, String(input.notes ?? ""), fc, { denominations: den, justification: input.justification ?? null });
    revalidatePath("/", "layout");
    return r;
  });
}
