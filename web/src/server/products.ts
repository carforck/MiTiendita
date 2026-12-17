import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { can } from "@/domain/permissions";
import { formatMoney, toCents, type Cents } from "@/domain/money";
import {
  changedPriceFields, codeKeys, diff, nameKey, validateCategory, validateInitialStock, validateProduct, type ProductInput,
} from "@/domain/products";
import { validateAliases } from "@/domain/assistant/aliases";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";
import { moveStock } from "./stock";

/** Lo que manda el formulario. Los campos de precio solo se aceptan con `product.price`. */
export interface ProductPayload {
  code: string;
  name: string;
  categoryId: number;
  icon: string | null;
  minStock: number;
  active: boolean;
  price?: string; // pesos, formato es-CO ("6.500", "6500,50")
  cost?: string;
  taxRate?: number;
  initialStock?: number; // solo en el alta, requiere `stock.adjust`
}
export interface CategoryPayload {
  name: string;
  icon: string;
  color: string;
}

const invalid = (errors: Record<string, string | undefined>) => {
  const first = Object.values(errors).find(Boolean) ?? "Revisa los datos.";
  return new BizError("invalid", first, { fields: errors });
};

/** Postgres 23505 (único) puede llegar envuelto por Drizzle en `cause`. */
function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } } | null;
  return err?.code === "23505" || err?.cause?.code === "23505";
}

const PRICE_LABEL = { price: "precio", cost: "costo", taxRate: "IVA" } as const;
const showPrice = (k: keyof typeof PRICE_LABEL, v: number) => (k === "taxRate" ? `${v} %` : formatMoney(v));

async function assertCategory(tx: Tx, categoryId: number) {
  const [c] = await tx.select({ id: schema.categories.id }).from(schema.categories).where(eq(schema.categories.id, categoryId));
  if (!c) throw invalid({ categoryId: "La categoría no existe." });
}
/** Clave normalizada del código en SQL (misma regla que `normalizeCode` en domain/products). */
const codeKeySql = sql<string>`regexp_replace(upper(${schema.products.code}), '[^A-Z0-9]', '', 'g')`;
/**
 * Condición "el producto tiene este código" comparando normalizado en los dos lados
 * ("7702-0010-40107" encuentra "7702001040107"; UPC-A = EAN-13 con 0). Sin clave → no coincide nada.
 */
export function codeMatches(code: string) {
  const keys = codeKeys(code);
  return keys.length ? inArray(codeKeySql, keys) : sql`false`;
}

async function assertCodeFree(tx: Tx, code: string, exceptId?: number) {
  const [dup] = await tx
    .select({ id: schema.products.id, name: schema.products.name })
    .from(schema.products)
    .where(exceptId ? and(codeMatches(code), ne(schema.products.id, exceptId)) : codeMatches(code))
    .limit(1);
  if (dup) throw invalid({ code: `El código ${code} ya es de “${dup.name}”.` });
}

function parseMoney(field: "price" | "cost", v: string | undefined): Cents | null {
  if (v === undefined || v.trim() === "") return field === "cost" ? 0 : null;
  return toCents(v);
}

export async function createProduct(user: SessionUser, p: ProductPayload) {
  if (!can(user.role, "product.manage")) throw new BizError("forbidden", "No tienes permiso para gestionar productos.");
  const canPrice = can(user.role, "product.price");
  const initialStock = p.initialStock ?? 0;
  const stockErr = validateInitialStock(initialStock);
  if (stockErr) throw invalid({ initialStock: stockErr });
  if (initialStock > 0 && !can(user.role, "stock.adjust")) throw new BizError("forbidden", "No tienes permiso para cargar stock inicial.");

  let price: Cents | null = 0, cost: Cents | null = 0, taxRate = 0, active = p.active;
  if (canPrice) {
    price = parseMoney("price", p.price);
    cost = parseMoney("cost", p.cost);
    taxRate = Number(p.taxRate ?? 0);
  } else {
    // H13: sin product.price no se fija precio. El producto nace inactivo hasta que el admin lo precie.
    const sent = [p.price, p.cost].some((v) => v !== undefined && v.trim() !== "" && toCents(v) !== 0) || (p.taxRate ?? 0) !== 0;
    if (sent) throw new BizError("forbidden", "Solo el administrador puede fijar precio, costo e IVA.");
    active = false;
  }
  const input: ProductInput = { code: p.code, name: p.name, categoryId: Number(p.categoryId), icon: p.icon || null, price, cost, taxRate, minStock: Number(p.minStock), active };
  const v = validateProduct(input);
  if (!v.ok) throw invalid(v.errors);
  const val = v.value;

  try {
    return await db.transaction(async (tx) => {
      await assertCategory(tx, val.categoryId);
      await assertCodeFree(tx, val.code);
      const [row] = await tx
        .insert(schema.products)
        .values({ code: val.code, name: val.name, categoryId: val.categoryId, icon: val.icon, price: val.price!, cost: val.cost!, taxRate: val.taxRate, minStock: val.minStock, active: val.active, stock: 0 })
        .returning({ id: schema.products.id });
      // R10: el producto nace en 0 y el stock inicial entra por el kardex
      if (initialStock > 0) await moveStock(tx, { productId: row.id, delta: initialStock, type: "initial", userId: user.id, reason: "Stock inicial" });
      await audit(tx, user, "create", "product", row.id,
        `Creó el producto ${val.name} (${val.code}) a ${formatMoney(val.price!)}${initialStock ? ` con stock inicial ${initialStock}` : ""}${val.active ? "" : " · inactivo"}`,
        { after: { ...val, initialStock } });
      return { id: row.id, warnings: v.warnings, active: val.active };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw invalid({ code: "Ese código ya existe." });
    throw e;
  }
}

const GENERAL_KEYS = ["code", "name", "categoryId", "icon", "minStock", "active"] as const;

export async function updateProduct(user: SessionUser, id: number, p: ProductPayload) {
  if (!can(user.role, "product.manage")) throw new BizError("forbidden", "No tienes permiso para gestionar productos.");
  if (!Number.isInteger(id)) throw new BizError("not_found", "Producto no encontrado.");
  const canPrice = can(user.role, "product.price");
  try {
    return await db.transaction(async (tx) => {
      const [cur] = await tx.select().from(schema.products).where(eq(schema.products.id, id)).for("update");
      if (!cur) throw new BizError("not_found", "Producto no encontrado.");
      const before: ProductInput = { code: cur.code, name: cur.name, categoryId: cur.categoryId, icon: cur.icon, price: cur.price, cost: cur.cost, taxRate: cur.taxRate, minStock: cur.minStock, active: cur.active };

      let price: Cents | null = cur.price, cost: Cents | null = cur.cost, taxRate = cur.taxRate;
      if (p.price !== undefined) price = parseMoney("price", p.price);
      if (p.cost !== undefined) cost = parseMoney("cost", p.cost);
      if (p.taxRate !== undefined) taxRate = Number(p.taxRate);
      const priceChanges = changedPriceFields({ price: cur.price, cost: cur.cost, taxRate: cur.taxRate }, { price: price ?? -1, cost: cost ?? -1, taxRate });
      // H13: el servidor rechaza el cambio aunque la petición llegue por POST directo
      if (priceChanges.length && !canPrice) throw new BizError("forbidden", "Solo el administrador puede cambiar precio, costo e IVA.");

      const v = validateProduct({ code: p.code, name: p.name, categoryId: Number(p.categoryId), icon: p.icon || null, price, cost, taxRate, minStock: Number(p.minStock), active: p.active });
      if (!v.ok) {
        if (v.errors.active && !canPrice) v.errors.active = "Para activarlo, un administrador debe ponerle precio de venta.";
        throw invalid(v.errors);
      }
      const after = v.value;
      if (after.code !== cur.code) await assertCodeFree(tx, after.code, id); // compara normalizado: no choca consigo mismo (exceptId)
      if (after.categoryId !== cur.categoryId) await assertCategory(tx, after.categoryId);

      const general = diff(before, after, GENERAL_KEYS);
      if (!general.changed.length && !priceChanges.length) return { id, warnings: v.warnings, changed: false };

      await tx
        .update(schema.products)
        .set({ code: after.code, name: after.name, categoryId: after.categoryId, icon: after.icon, price: after.price!, cost: after.cost!, taxRate: after.taxRate, minStock: after.minStock, active: after.active, updatedAt: sql`now()` })
        .where(eq(schema.products.id, id));

      if (general.changed.length) {
        const what = general.changed.includes("active") && general.changed.length === 1
          ? (after.active ? "Reactivó" : "Desactivó")
          : `Editó (${general.changed.join(", ")})`;
        await audit(tx, user, "update", "product", id, `${what} el producto ${after.name}`, { before: general.before, after: general.after });
      }
      if (priceChanges.length) {
        const parts = priceChanges.map((k) => `${PRICE_LABEL[k]} ${showPrice(k, before[k]!)} → ${showPrice(k, after[k]!)}`);
        const pb = Object.fromEntries(priceChanges.map((k) => [k, before[k]]));
        const pa = Object.fromEntries(priceChanges.map((k) => [k, after[k]]));
        await audit(tx, user, "price_change", "product", id, `Cambió ${parts.join(", ")} de ${after.name}`, { before: pb, after: pa });
      }
      return { id, warnings: v.warnings, changed: true };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw invalid({ code: "Ese código ya existe." });
    throw e;
  }
}

export async function saveCategory(user: SessionUser, id: number | null, p: CategoryPayload) {
  if (!can(user.role, "product.manage")) throw new BizError("forbidden", "No tienes permiso para gestionar categorías.");
  const v = validateCategory(p);
  if (!v.ok) throw invalid(v.errors);
  const val = v.value;
  try {
    return await db.transaction(async (tx) => {
      const all = await tx.select().from(schema.categories);
      const dup = all.find((c) => c.id !== id && nameKey(c.name) === nameKey(val.name));
      if (dup) throw invalid({ name: `Ya existe la categoría “${dup.name}”.` });
      if (id === null) {
        const [row] = await tx.insert(schema.categories).values(val).returning({ id: schema.categories.id });
        await audit(tx, user, "create", "category", row.id, `Creó la categoría ${val.name}`, { after: val });
        return { id: row.id };
      }
      const cur = all.find((c) => c.id === id);
      if (!cur) throw new BizError("not_found", "Categoría no encontrada.");
      const d = diff({ name: cur.name, icon: cur.icon, color: cur.color }, val, ["name", "icon", "color"]);
      if (!d.changed.length) return { id };
      await tx.update(schema.categories).set(val).where(eq(schema.categories.id, id));
      await audit(tx, user, "update", "category", id, `Editó la categoría ${val.name} (${d.changed.join(", ")})`, { before: d.before, after: d.after });
      return { id };
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw invalid({ name: "Ya existe una categoría con ese nombre." });
    throw e;
  }
}

/* ---------- Lecturas ---------- */

export async function listCategories() {
  return db
    .select({ id: schema.categories.id, name: schema.categories.name, icon: schema.categories.icon, color: schema.categories.color, active: schema.categories.active, products: sql<number>`count(${schema.products.id})::int` })
    .from(schema.categories)
    .leftJoin(schema.products, eq(schema.products.categoryId, schema.categories.id))
    .groupBy(schema.categories.id)
    .orderBy(asc(schema.categories.id));
}

export async function listProducts() {
  return db
    .select({
      id: schema.products.id, code: schema.products.code, name: schema.products.name, icon: schema.products.icon, categoryId: schema.products.categoryId,
      price: schema.products.price, cost: schema.products.cost, taxRate: schema.products.taxRate, stock: schema.products.stock,
      minStock: schema.products.minStock, active: schema.products.active, imageAt: schema.products.imageAt,
    })
    .from(schema.products)
    .orderBy(asc(schema.products.name));
}

export async function getProduct(id: number) {
  const [p] = await db.select().from(schema.products).where(eq(schema.products.id, id));
  return p ?? null;
}

export async function productMovements(id: number, limit = 30) {
  return db
    .select({ m: schema.stockMovements, user: schema.users.name })
    .from(schema.stockMovements)
    .leftJoin(schema.users, eq(schema.users.id, schema.stockMovements.userId))
    .where(eq(schema.stockMovements.productId, id))
    .orderBy(desc(schema.stockMovements.id))
    .limit(limit);
}

/** Alias del producto para el Ayudante ("pan", "pola"). Solo quien gestiona productos. */
export async function saveProductAliases(user: SessionUser, id: number, input: unknown) {
  if (!can(user.role, "product.manage")) throw new BizError("forbidden", "No tienes permiso para gestionar productos.");
  const v = validateAliases(input);
  if (!v.ok) throw new BizError("invalid", v.error);
  return db.transaction(async (tx) => {
    const [cur] = await tx.select({ name: schema.products.name, aliases: schema.products.aliases }).from(schema.products).where(eq(schema.products.id, id)).for("update");
    if (!cur) throw new BizError("not_found", "Producto no encontrado.");
    if (cur.aliases.join("|") === v.value.join("|")) return { aliases: v.value };
    await tx.update(schema.products).set({ aliases: v.value, updatedAt: sql`now()` }).where(eq(schema.products.id, id));
    await audit(tx, user, "update", "product", id, `Cambió los alias de ${cur.name}: ${v.value.length ? v.value.join(", ") : "(ninguno)"}`, { before: cur.aliases, after: v.value });
    return { aliases: v.value };
  });
}
