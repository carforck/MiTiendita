import "server-only";
import { and, asc, desc, eq, ilike, ne, or, sql, type SQL } from "drizzle-orm";
import { db, schema, type Tx } from "@/db";
import { can } from "@/domain/permissions";
import { changedFields, docBase, searchTerms, validateCustomer, type CustomerData, type CustomerInput } from "@/domain/customers";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError, isUniqueViolation } from "./errors";
import { applyCreditTerms, type CreditTermsInput } from "./credit";

export type CustomerRef = { id: number; name: string; docId: string | null };
export interface CustomerStats {
  purchases: number;
  spent: number; // céntimos, neto de devoluciones, sin ventas anuladas
  lastPurchase: Date | null;
}

const c = schema.customers;
const s = schema.sales;

/** R21: sin `sale.view_all` solo cuentan las ventas propias del usuario. */
const scopeOf = (user: SessionUser): SQL | undefined => (can(user.role, "sale.view_all") ? undefined : eq(s.userId, user.id));

/** Devoluciones por venta (subconsulta reutilizable). */
const returnsBySale = () =>
  db
    .select({ saleId: schema.saleReturns.saleId, returned: sql<number>`sum(${schema.saleReturns.total})`.mapWith(Number).as("returned") })
    .from(schema.saleReturns)
    .groupBy(schema.saleReturns.saleId)
    .as("rt");

/** Totales por cliente de las ventas completadas visibles para el usuario. */
function statsSubquery(user: SessionUser, customerId?: number) {
  const rt = returnsBySale();
  return db
    .select({
      customerId: s.customerId,
      purchases: sql<number>`count(*)`.mapWith(Number).as("purchases"),
      spent: sql<number>`sum(${s.total} - coalesce(${rt.returned}, 0))`.mapWith(Number).as("spent"),
      lastPurchase: sql<Date>`max(${s.createdAt})`.as("last_purchase"),
    })
    .from(s)
    .leftJoin(rt, eq(rt.saleId, s.id))
    .where(and(eq(s.status, "completed"), customerId ? eq(s.customerId, customerId) : sql`${s.customerId} is not null`, scopeOf(user)))
    .groupBy(s.customerId)
    .as("st");
}

const likeEscape = (t: string) => t.replace(/[\\%_]/g, (m) => `\\${m}`);
// Búsqueda sin tildes ni mayúsculas ("fogon" encuentra "Fogón") sin depender de la extensión unaccent
const FROM = "áéíóúüñàèìòù";
const TO = "aeiouunaeiou";
const fold = (t: string) => t.toLowerCase().replace(/[áéíóúüñàèìòù]/g, (ch) => TO[FROM.indexOf(ch)]);
const foldedName = sql`translate(lower(${c.name}), ${FROM}, ${TO})`;

/** Listado con búsqueda por nombre, documento o celular. Los totales respetan R21. */
export async function listCustomers(user: SessionUser, q?: string | null, limit = 200) {
  const st = statsSubquery(user);
  const terms = searchTerms(q);
  let where: SQL | undefined;
  if (terms) {
    const conds: SQL[] = [sql`${foldedName} like ${`%${likeEscape(fold(terms.text))}%`}`];
    if (terms.digits) conds.push(ilike(c.docId, `%${terms.digits}%`), ilike(c.phone, `%${terms.digits}%`));
    else conds.push(ilike(c.docId, `%${likeEscape(terms.text)}%`), ilike(c.email, `%${likeEscape(terms.text.toLowerCase())}%`));
    where = or(...conds);
  }
  const rows = await db
    .select({
      id: c.id, name: c.name, docId: c.docId, phone: c.phone, email: c.email, createdAt: c.createdAt, active: c.active,
      creditEnabled: c.creditEnabled, creditBalance: c.creditBalance,
      purchases: sql<number>`coalesce(${st.purchases}, 0)`.mapWith(Number),
      spent: sql<number>`coalesce(${st.spent}, 0)`.mapWith(Number),
      lastPurchase: st.lastPurchase,
    })
    .from(c)
    .leftJoin(st, eq(st.customerId, c.id))
    .where(where)
    .orderBy(sql`${st.lastPurchase} desc nulls last`, asc(c.name), asc(c.id))
    .limit(limit + 1);
  const [{ total }] = await db.select({ total: sql<number>`count(*)`.mapWith(Number) }).from(c);
  return { rows: rows.slice(0, limit).map(fixDate), more: rows.length > limit, total };
}

// `max()` de una subconsulta llega como texto con postgres-js: se convierte a Date
function fixDate<T extends { lastPurchase: Date | string | null }>(r: T): T & { lastPurchase: Date | null } {
  return { ...r, lastPurchase: r.lastPurchase ? new Date(r.lastPurchase) : null };
}

/** Ficha: datos, totales e historial (R21: sin `sale.view_all`, solo las ventas propias). */
export async function getCustomer(user: SessionUser, id: number) {
  const [customer] = await db.select().from(c).where(eq(c.id, id));
  if (!customer) return null;
  const rt = returnsBySale();
  const sales = await db
    .select({
      id: s.id, createdAt: s.createdAt, total: s.total, status: s.status, seller: schema.users.name,
      returned: sql<number>`coalesce(${rt.returned}, 0)`.mapWith(Number),
      items: sql<number>`(select coalesce(sum(${schema.saleLines.quantity}), 0) from ${schema.saleLines} where ${schema.saleLines.saleId} = ${s.id})`.mapWith(Number),
    })
    .from(s)
    .innerJoin(schema.users, eq(schema.users.id, s.userId))
    .leftJoin(rt, eq(rt.saleId, s.id))
    .where(and(eq(s.customerId, id), scopeOf(user)))
    .orderBy(desc(s.createdAt), desc(s.id))
    .limit(500);
  const done = sales.filter((x) => x.status === "completed");
  const stats: CustomerStats = {
    purchases: done.length,
    spent: done.reduce((t, x) => t + x.total - x.returned, 0),
    lastPurchase: done[0]?.createdAt ?? null,
  };
  return { customer, stats, sales };
}

async function assertDocFree(tx: Tx, docId: string, exceptId?: number) {
  const base = docBase(docId);
  // Serializa altas/ediciones del mismo documento (CC y NIT con/sin DV comparten base)
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"customer_doc:" + base}))`);
  const [dup] = await tx
    .select({ id: c.id, name: c.name, docId: c.docId })
    .from(c)
    .where(and(or(eq(c.docId, docId), sql`split_part(${c.docId}, '-', 1) = ${base}`), exceptId ? ne(c.id, exceptId) : undefined))
    .limit(1);
  if (dup) throw duplicateError(dup);
}

const duplicateError = (dup: { id: number; name: string; docId: string | null }) =>
  new BizError("duplicate_doc", `Ya existe un cliente con el documento ${dup.docId}: ${dup.name}.`, {
    fields: { docId: `Ya está registrado a nombre de ${dup.name}.` },
    customerId: dup.id,
  });

function invalid(errors: Record<string, string>) {
  return new BizError("invalid", "Revisa los datos del cliente.", { fields: errors });
}

const label = (d: CustomerData) => [d.name, d.docId && `doc. ${d.docId}`].filter(Boolean).join(", ");

async function onUniqueViolation<T>(fn: () => Promise<T>, docId: string | null): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e) && docId) {
      const [dup] = await db.select({ id: c.id, name: c.name, docId: c.docId }).from(c).where(eq(c.docId, docId));
      if (dup) throw duplicateError(dup);
    }
    throw e;
  }
}

export async function createCustomer(user: SessionUser, input: CustomerInput, credit?: CreditTermsInput | null): Promise<CustomerRef> {
  if (!can(user.role, "sale.create")) throw new BizError("forbidden", "No tienes permiso para crear clientes.");
  const v = validateCustomer(input);
  if (!v.ok) throw invalid(v.errors);
  const data = v.data;
  return onUniqueViolation(
    () =>
      db.transaction(async (tx) => {
        if (data.docId) await assertDocFree(tx, data.docId);
        const [row] = await tx.insert(c).values(data).returning({ id: c.id, name: c.name, docId: c.docId });
        await audit(tx, user, "create", "client", row.id, `Creó el cliente ${label(data)}`, { after: data });
        if (credit) await applyCreditTerms(tx, user, row.id, credit); // valida permiso (solo admin) y deja su auditoría
        return row;
      }),
    data.docId,
  );
}

export async function updateCustomer(user: SessionUser, id: number, input: CustomerInput, credit?: CreditTermsInput | null): Promise<CustomerRef & { changed: boolean }> {
  if (!can(user.role, "sale.create")) throw new BizError("forbidden", "No tienes permiso para editar clientes.");
  if (!Number.isInteger(id) || id <= 0) throw new BizError("not_found", "Cliente no encontrado.");
  const [current] = await db.select().from(c).where(eq(c.id, id));
  if (!current) throw new BizError("not_found", "Cliente no encontrado.");
  const v = validateCustomer(input, { currentDocId: current.docId });
  if (!v.ok) throw invalid(v.errors);
  const data = v.data;
  return onUniqueViolation(
    () =>
      db.transaction(async (tx) => {
        const [locked] = await tx.select().from(c).where(eq(c.id, id)).for("update");
        if (!locked) throw new BizError("not_found", "Cliente no encontrado.");
        const before: CustomerData = { name: locked.name, docId: locked.docId, phone: locked.phone, email: locked.email };
        const fields = changedFields(before, data);
        const creditChanged = credit ? await applyCreditTerms(tx, user, id, credit) : false;
        if (fields.length === 0) return { id, name: locked.name, docId: locked.docId, changed: creditChanged };
        if (data.docId && data.docId !== locked.docId) await assertDocFree(tx, data.docId, id);
        // sales.customerName es copia histórica: no se reescribe
        await tx.update(c).set(data).where(eq(c.id, id));
        const pick = (o: CustomerData) => Object.fromEntries(fields.map((k) => [k, o[k]]));
        await audit(tx, user, "update", "client", id, `Editó el cliente ${data.name} (${fields.map((f) => FIELD_LABEL[f]).join(", ")})`, {
          before: pick(before), after: pick(data),
        });
        return { id, name: data.name, docId: data.docId, changed: true };
      }),
    data.docId,
  );
}

const FIELD_LABEL: Record<keyof CustomerData, string> = { name: "nombre", docId: "documento", phone: "celular", email: "correo" };

/**
 * Guarda el WhatsApp de un cliente para enviarle la factura (desde el cobro).
 * - Con `customerId`: actualiza solo el celular (misma validación y auditoría que editar).
 * - Sin cliente (consumidor final): si ya hay un cliente activo con ese celular lo reutiliza; si no, lo crea.
 */
export async function saveCustomerPhone(
  user: SessionUser,
  input: { customerId: number | null; name: string; phone: string },
): Promise<{ id: number; name: string; phone: string; created: boolean }> {
  if (input.customerId) {
    const [cur] = await db.select().from(c).where(eq(c.id, input.customerId));
    if (!cur) throw new BizError("not_found", "Cliente no encontrado.");
    const r = await updateCustomer(user, cur.id, { name: cur.name, docId: cur.docId, phone: input.phone, email: cur.email });
    const [row] = await db.select({ phone: c.phone }).from(c).where(eq(c.id, cur.id));
    return { id: r.id, name: r.name, phone: row.phone ?? "", created: false };
  }
  const v = validateCustomer({ name: input.name, phone: input.phone });
  if (!v.ok) throw invalid(v.errors);
  const [existing] = await db.select({ id: c.id, name: c.name }).from(c).where(and(eq(c.phone, v.data.phone!), eq(c.active, true))).limit(1);
  if (existing) return { ...existing, phone: v.data.phone!, created: false };
  const r = await createCustomer(user, { name: input.name, phone: input.phone });
  return { id: r.id, name: r.name, phone: v.data.phone!, created: true };
}
