import "server-only";
import { eq, sql } from "drizzle-orm";
import { schema, type Tx } from "@/db";
import { applyStockDelta, type StockMovementType } from "@/domain/stock";
import { BizError } from "./errors";

/** Única puerta de escritura de products.stock: bloquea la fila, valida ≥ 0 y deja kardex. */
export async function moveStock(
  tx: Tx,
  p: { productId: number; delta: number; type: StockMovementType; userId: number; refType?: string; refId?: number; reason?: string },
) {
  const [row] = await tx
    .select({ stock: schema.products.stock, name: schema.products.name })
    .from(schema.products)
    .where(eq(schema.products.id, p.productId))
    .for("update");
  if (!row) throw new BizError("not_found", "Producto no encontrado.");
  const r = applyStockDelta(row.stock, p.delta);
  if (!r.ok) throw new BizError("stock", `Stock insuficiente de ${row.name}: hay ${r.available}.`, { productId: p.productId, available: r.available });
  await tx.update(schema.products).set({ stock: r.after, updatedAt: sql`now()` }).where(eq(schema.products.id, p.productId));
  await tx.insert(schema.stockMovements).values({
    productId: p.productId,
    type: p.type,
    delta: p.delta,
    before: row.stock,
    after: r.after,
    refType: p.refType,
    refId: p.refId,
    reason: p.reason,
    userId: p.userId,
  });
  return r.after;
}
