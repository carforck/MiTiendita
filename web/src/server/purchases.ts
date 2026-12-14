import "server-only";
import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { formatMoney } from "@/domain/money";
import {
  INVOICE_MIN_LEN, PURCHASE_ERROR_MSG, SUPPLIER_ERROR_MSG, buildPurchase, costChanges, invoiceKey, normalizeInvoiceRef, normalizeSupplier,
  type PurchaseLineInput, type SupplierInput,
} from "@/domain/purchases";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";
import { moveStock } from "./stock";

export interface PurchaseInput {
  supplierId: number;
  invoiceRef: string;
  lines: PurchaseLineInput[];
}

const sameInvoice = (ref: string) => sql`upper(regexp_replace(trim(${schema.purchases.invoiceRef}), '\\s+', ' ', 'g')) = ${invoiceKey(ref)}`;

/**
 * Registra una compra en una sola transacción (R25, H5, H7). El total, los subtotales y los cambios de costo
 * se calculan aquí. La compra queda inmutable: no hay edición ni borrado (H8).
 */
export async function createPurchase(user: SessionUser, input: PurchaseInput) {
  const invoiceRef = normalizeInvoiceRef(input?.invoiceRef);
  if (!invoiceRef) throw new BizError("invalid_invoice", `La factura o remisión debe tener al menos ${INVOICE_MIN_LEN} caracteres (máximo 40).`);
  if (!Number.isInteger(input.supplierId) || input.supplierId <= 0) throw new BizError("invalid_supplier", "Elige un proveedor.");
  const built = buildPurchase(Array.isArray(input.lines) ? input.lines.map((l) => ({ productId: l?.productId, quantity: l?.quantity, unitCost: l?.unitCost })) : []);
  if (!built.ok) throw new BizError(built.error, PURCHASE_ERROR_MSG[built.error], built.productId ? { productId: built.productId } : undefined);

  return db.transaction(async (tx) => {
    // Bloquear al proveedor serializa las compras del mismo proveedor: dos envíos simultáneos de la misma
    // factura no pueden pasar ambos la verificación de duplicado (no hay índice único en invoice_ref).
    const [supplier] = await tx.select().from(schema.suppliers).where(eq(schema.suppliers.id, input.supplierId)).for("update");
    if (!supplier) throw new BizError("invalid_supplier", "El proveedor no existe.");
    if (!supplier.active) throw new BizError("invalid_supplier", "El proveedor está desactivado. Reactívalo en Proveedores para comprarle.");
    const [dup] = await tx
      .select({ id: schema.purchases.id, ref: schema.purchases.invoiceRef })
      .from(schema.purchases)
      .where(and(eq(schema.purchases.supplierId, supplier.id), sameInvoice(invoiceRef)))
      .limit(1);
    if (dup) throw new BizError("duplicate_invoice", `La factura ${dup.ref} de ${supplier.name} ya está registrada en la compra #${dup.id}.`, { purchaseId: dup.id });

    const ids = built.lines.map((l) => l.productId).sort((a, b) => a - b);
    // Bloqueo en orden de id (igual que el cobro) para evitar interbloqueos
    const prods = await tx
      .select({ id: schema.products.id, name: schema.products.name, cost: schema.products.cost, active: schema.products.active })
      .from(schema.products)
      .where(inArray(schema.products.id, ids))
      .orderBy(asc(schema.products.id))
      .for("update");
    const byId = new Map(prods.map((p) => [p.id, p]));
    for (const id of ids) {
      const p = byId.get(id);
      if (!p || !p.active) throw new BizError("product_unavailable", "Un producto de la compra no existe o está inactivo.", { productId: id });
    }
    const changes = costChanges(built.lines, new Map(prods.map((p) => [p.id, p.cost])));

    const [purchase] = await tx
      .insert(schema.purchases)
      .values({ supplierId: supplier.id, userId: user.id, invoiceRef, total: built.total })
      .returning();
    await tx.insert(schema.purchaseLines).values(built.lines.map((l) => ({ purchaseId: purchase.id, productId: l.productId, quantity: l.quantity, unitCost: l.unitCost })));
    for (const l of built.lines) {
      await moveStock(tx, { productId: l.productId, delta: l.quantity, type: "purchase", userId: user.id, refType: "purchase", refId: purchase.id });
    }
    // H5: el costo del producto pasa a ser el último costo de compra
    for (const c of changes) {
      await tx.update(schema.products).set({ cost: c.after, updatedAt: sql`now()` }).where(eq(schema.products.id, c.productId));
    }
    const units = built.lines.reduce((s, l) => s + l.quantity, 0);
    await audit(
      tx, user, "create", "purchase", purchase.id,
      `Compra #${purchase.id} a ${supplier.name} (factura ${invoiceRef}) por ${formatMoney(built.total)}: ${built.lines.length} producto${built.lines.length === 1 ? "" : "s"}, ${units} unidades`,
      {
        supplierId: supplier.id,
        invoiceRef,
        total: built.total,
        lines: built.lines.map((l) => ({ ...l, name: byId.get(l.productId)!.name, previousCost: byId.get(l.productId)!.cost })),
        costChanges: changes.map((c) => ({ ...c, name: byId.get(c.productId)!.name })),
      },
    );
    return { purchaseId: purchase.id, total: built.total };
  });
}

function supplierOrThrow(input: SupplierInput) {
  const r = normalizeSupplier(input ?? { name: "" });
  if (!r.ok) throw new BizError(`supplier_${r.error}`, SUPPLIER_ERROR_MSG[r.error]);
  return r.value;
}

async function assertUniqueName(name: string, exceptId?: number) {
  const [d] = await db
    .select({ id: schema.suppliers.id })
    .from(schema.suppliers)
    .where(and(sql`lower(${schema.suppliers.name}) = ${name.toLowerCase()}`, exceptId ? ne(schema.suppliers.id, exceptId) : undefined))
    .limit(1);
  if (d) throw new BizError("supplier_duplicate", `Ya existe un proveedor llamado ${name}.`);
}

export async function createSupplier(user: SessionUser, input: SupplierInput) {
  const v = supplierOrThrow(input);
  await assertUniqueName(v.name);
  return db.transaction(async (tx) => {
    const [s] = await tx.insert(schema.suppliers).values(v).returning();
    await audit(tx, user, "create", "supplier", s.id, `Proveedor ${s.name} creado`, v);
    return { id: s.id, name: s.name, company: s.company, phone: s.phone, email: s.email };
  });
}

export async function updateSupplier(user: SessionUser, id: number, input: SupplierInput) {
  if (!Number.isInteger(id)) throw new BizError("invalid", "Proveedor no válido.");
  const v = supplierOrThrow(input);
  await assertUniqueName(v.name, id);
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(schema.suppliers).where(eq(schema.suppliers.id, id)).for("update");
    if (!before) throw new BizError("not_found", "Proveedor no encontrado.");
    await tx.update(schema.suppliers).set(v).where(eq(schema.suppliers.id, id));
    await audit(tx, user, "update", "supplier", id, `Proveedor ${v.name} actualizado`, {
      before: { name: before.name, company: before.company, phone: before.phone, email: before.email },
      after: v,
    });
    return { id };
  });
}

/* ---------- Lecturas ---------- */

export async function listPurchases(limit = 200) {
  return db
    .select({
      id: schema.purchases.id,
      invoiceRef: schema.purchases.invoiceRef,
      total: schema.purchases.total,
      createdAt: schema.purchases.createdAt,
      supplier: schema.suppliers.name,
      user: schema.users.name,
      items: sql<number>`(select count(*)::int from ${schema.purchaseLines} where ${schema.purchaseLines.purchaseId} = ${schema.purchases.id})`,
      units: sql<number>`(select coalesce(sum(${schema.purchaseLines.quantity}), 0)::int from ${schema.purchaseLines} where ${schema.purchaseLines.purchaseId} = ${schema.purchases.id})`,
    })
    .from(schema.purchases)
    .innerJoin(schema.suppliers, eq(schema.suppliers.id, schema.purchases.supplierId))
    .innerJoin(schema.users, eq(schema.users.id, schema.purchases.userId))
    .orderBy(desc(schema.purchases.id))
    .limit(limit);
}

export async function getPurchase(id: number) {
  const [head] = await db
    .select({ p: schema.purchases, supplier: schema.suppliers, user: schema.users.name })
    .from(schema.purchases)
    .innerJoin(schema.suppliers, eq(schema.suppliers.id, schema.purchases.supplierId))
    .innerJoin(schema.users, eq(schema.users.id, schema.purchases.userId))
    .where(eq(schema.purchases.id, id));
  if (!head) return null;
  const lines = await db
    .select({
      id: schema.purchaseLines.id,
      productId: schema.purchaseLines.productId,
      quantity: schema.purchaseLines.quantity,
      unitCost: schema.purchaseLines.unitCost,
      name: schema.products.name,
      code: schema.products.code,
      icon: sql<string>`coalesce(${schema.products.icon}, ${schema.categories.icon})`,
      color: schema.categories.color,
      category: schema.categories.name,
    })
    .from(schema.purchaseLines)
    .innerJoin(schema.products, eq(schema.products.id, schema.purchaseLines.productId))
    .innerJoin(schema.categories, eq(schema.categories.id, schema.products.categoryId))
    .where(eq(schema.purchaseLines.purchaseId, id))
    .orderBy(asc(schema.purchaseLines.id));
  // Costo anterior de cada línea, tomado de la auditoría escrita en la misma transacción
  const [log] = await db
    .select({ data: schema.auditLog.data })
    .from(schema.auditLog)
    .where(and(eq(schema.auditLog.entity, "purchase"), eq(schema.auditLog.entityId, id), eq(schema.auditLog.action, "create")))
    .limit(1);
  const logged = (log?.data as { lines?: { productId: number; previousCost?: number }[] } | null)?.lines ?? [];
  const prevCost = new Map(logged.map((c) => [c.productId, c.previousCost]));
  return { ...head, lines: lines.map((l) => ({ ...l, previousCost: prevCost.get(l.productId) ?? null })) };
}

export async function listSuppliers() {
  return db
    .select({
      id: schema.suppliers.id,
      name: schema.suppliers.name,
      company: schema.suppliers.company,
      phone: schema.suppliers.phone,
      email: schema.suppliers.email,
      active: schema.suppliers.active,
      purchases: count(schema.purchases.id),
      lastPurchase: sql<Date | null>`max(${schema.purchases.createdAt})`.mapWith(schema.purchases.createdAt),
    })
    .from(schema.suppliers)
    .leftJoin(schema.purchases, eq(schema.purchases.supplierId, schema.suppliers.id))
    .groupBy(schema.suppliers.id)
    .orderBy(asc(schema.suppliers.name));
}

/** Catálogo para el formulario de compra (productos activos con su ícono de categoría). */
export async function purchasableProducts() {
  return db
    .select({
      id: schema.products.id,
      code: schema.products.code,
      name: schema.products.name,
      cost: schema.products.cost,
      stock: schema.products.stock,
      icon: sql<string>`coalesce(${schema.products.icon}, ${schema.categories.icon})`,
      color: schema.categories.color,
      category: schema.categories.name,
    })
    .from(schema.products)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.products.categoryId))
    .where(eq(schema.products.active, true))
    .orderBy(asc(schema.products.name));
}
