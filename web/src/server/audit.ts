import "server-only";
import type { Tx } from "@/db";
import { schema } from "@/db";
import type { SessionUser } from "./auth";

/** Se escribe dentro de la transacción de la operación: si falla, falla todo (corrige hallazgo #3). */
export async function audit(
  tx: Tx,
  user: SessionUser,
  action: string,
  entity: string,
  entityId: number | null,
  summary: string,
  data?: unknown,
) {
  await tx.insert(schema.auditLog).values({ userId: user.id, userName: user.name, action, entity, entityId, summary, data: data ?? null });
}
