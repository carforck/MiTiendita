import "server-only";
import { and, eq, ne, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { db, schema, type Tx } from "@/db";
import { checkUserChange } from "@/domain/users";
import type { Permission } from "@/domain/permissions";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";
import { activeAdmins, lockUsers } from "./users";

/**
 * Eliminar o desactivar registros maestros.
 * Regla: solo se borra de verdad lo que nunca se usó. Si tiene ventas, compras,
 * movimientos, etc., se desactiva para no romper el historial (se puede reactivar).
 */
export const ENTITIES = ["product", "category", "supplier", "customer", "user", "method"] as const;
export type Entity = (typeof ENTITIES)[number];
export const isEntity = (e: unknown): e is Entity => typeof e === "string" && (ENTITIES as readonly string[]).includes(e);

interface Use { table: PgTable; col: PgColumn; label: string; where?: SQL }
interface Spec {
  table: PgTable & { id: PgColumn; active: PgColumn };
  name: PgColumn;
  label: string; // "el producto"
  perm: Permission;
  uses: Use[];
}

const s = schema;
const SPECS: Record<Entity, Spec> = {
  product: {
    table: s.products, name: s.products.name, label: "el producto", perm: "product.manage",
    uses: [
      { table: s.saleLines, col: s.saleLines.productId, label: "ventas" },
      { table: s.purchaseLines, col: s.purchaseLines.productId, label: "compras" },
      { table: s.saleReturnItems, col: s.saleReturnItems.productId, label: "devoluciones" },
      // el stock inicial no cuenta como uso; cualquier otro movimiento sí
      { table: s.stockMovements, col: s.stockMovements.productId, label: "movimientos de inventario", where: ne(s.stockMovements.type, "initial") },
    ],
  },
  category: {
    table: s.categories, name: s.categories.name, label: "la categoría", perm: "product.manage",
    uses: [{ table: s.products, col: s.products.categoryId, label: "productos" }],
  },
  supplier: {
    table: s.suppliers, name: s.suppliers.name, label: "el proveedor", perm: "purchase.manage",
    uses: [
      { table: s.purchases, col: s.purchases.supplierId, label: "compras" },
      { table: s.expenses, col: s.expenses.supplierId, label: "pagos o gastos" },
    ],
  },
  customer: {
    table: s.customers, name: s.customers.name, label: "el cliente", perm: "sale.view_all", // solo admin: el cajero crea y edita, no borra
    uses: [
      { table: s.sales, col: s.sales.customerId, label: "ventas" },
      { table: s.customerCreditMoves, col: s.customerCreditMoves.customerId, label: "movimientos de fiado" },
    ],
  },
  user: {
    table: s.users, name: s.users.name, label: "el usuario", perm: "user.manage",
    uses: [
      { table: s.sales, col: s.sales.userId, label: "ventas" },
      { table: s.cashSessions, col: s.cashSessions.userId, label: "turnos de caja" },
      { table: s.purchases, col: s.purchases.userId, label: "compras" },
      { table: s.expenses, col: s.expenses.userId, label: "gastos" },
      { table: s.saleReturns, col: s.saleReturns.userId, label: "devoluciones" },
      { table: s.stockMovements, col: s.stockMovements.userId, label: "movimientos de inventario" },
      { table: s.cashMoves, col: s.cashMoves.userId, label: "movimientos de caja" },
      { table: s.sales, col: s.sales.voidedBy, label: "anulaciones" },
      { table: s.expenses, col: s.expenses.reviewedBy, label: "revisiones de gastos" },
      { table: s.customerCreditMoves, col: s.customerCreditMoves.userId, label: "movimientos de fiado" },
    ],
  },
  method: {
    table: s.paymentMethods, name: s.paymentMethods.name, label: "el método de pago", perm: "settings.manage",
    uses: [
      { table: s.salePayments, col: s.salePayments.methodId, label: "pagos" },
      { table: s.saleReturns, col: s.saleReturns.refundMethodId, label: "reembolsos" },
      { table: s.customerCreditMoves, col: s.customerCreditMoves.methodId, label: "abonos de fiado" },
    ],
  },
};

export const permissionFor = (e: Entity) => SPECS[e].perm;

export type UseCount = { label: string; count: number };

async function countUses(tx: Tx, spec: Spec, id: number): Promise<UseCount[]> {
  const out: UseCount[] = [];
  for (const u of spec.uses) {
    const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(u.table).where(and(eq(u.col, id), u.where));
    if (r.n > 0) out.push({ label: u.label, count: r.n });
  }
  return out;
}

async function lockRow(tx: Tx, spec: Spec, id: number) {
  if (!Number.isInteger(id) || id <= 0) throw new BizError("invalid", "Registro no válido.");
  const [row] = (await tx.select().from(spec.table).where(eq(spec.table.id, id)).for("update")) as Record<string, unknown>[];
  if (!row) throw new BizError("not_found", `No existe ${spec.label}.`);
  return row;
}

/** Reglas propias que impiden desactivar o borrar, más allá del historial. */
async function guard(tx: Tx, actor: SessionUser, e: Entity, row: Record<string, unknown>) {
  if (e === "method" && row.kind === "cash")
    throw new BizError("cash_method", "El efectivo no se puede eliminar ni desactivar: es el único método que da vuelto.");
  if (e === "method" && row.active) {
    const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(s.paymentMethods).where(eq(s.paymentMethods.active, true));
    if (r.n <= 1) throw new BizError("last_method", "Debe quedar al menos un método de pago activo.");
  }
  if (e === "user") {
    await lockUsers(tx);
    const g = checkUserChange(actor.id, row as never, { role: row.role as never, active: false }, await activeAdmins(tx));
    if (g === "self_deactivate") throw new BizError(g, "No puedes eliminarte ni desactivarte a ti mismo.");
    if (g === "last_admin") throw new BizError(g, "Debe quedar al menos un administrador activo.");
  }
}

export type RemoveResult = { deleted: true } | { deleted: false; uses: UseCount[]; active: boolean };

/** Borra si nunca se usó; si se usó no toca nada y devuelve los usos para ofrecer "Desactivar". */
export async function removeRecord(actor: SessionUser, e: Entity, id: number): Promise<RemoveResult> {
  const spec = SPECS[e];
  return db.transaction(async (tx) => {
    const row = await lockRow(tx, spec, id);
    const uses = await countUses(tx, spec, id);
    if (uses.length) return { deleted: false, uses, active: row.active as boolean };
    await guard(tx, actor, e, row);
    if (e === "product") await tx.delete(s.stockMovements).where(eq(s.stockMovements.productId, id)); // solo stock inicial
    if (e === "user") await tx.delete(s.sessions).where(eq(s.sessions.userId, id));
    await tx.delete(spec.table).where(eq(spec.table.id, id));
    const { passwordHash: _, ...snapshot } = row; // nunca guardar el hash en la auditoría
    void _;
    await audit(tx, actor, "delete", e, id, `Eliminó ${spec.label} ${String(row.name)} (sin uso)`, snapshot);
    return { deleted: true };
  });
}

/** Desactivar oculta el registro de ventas, compras y selectores; el historial se conserva. */
export async function setRecordActive(actor: SessionUser, e: Entity, id: number, active: boolean) {
  const spec = SPECS[e];
  return db.transaction(async (tx) => {
    const row = await lockRow(tx, spec, id);
    if (row.active === active) return { changed: false };
    if (!active) await guard(tx, actor, e, row);
    if (e === "product" && active && !(Number(row.price) > 0))
      throw new BizError("no_price", "Ponle precio de venta antes de activarlo.");
    await tx.update(spec.table).set({ active } as never).where(eq(spec.table.id, id));
    if (e === "user" && !active) await tx.delete(s.sessions).where(eq(s.sessions.userId, id));
    await audit(tx, actor, active ? "activate" : "deactivate", e, id, `${active ? "Reactivó" : "Desactivó"} ${spec.label} ${String(row.name)}`);
    return { changed: true };
  });
}
