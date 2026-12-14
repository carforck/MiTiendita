import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";

export const METHOD_ICONS = ["banknote", "credit-card", "smartphone", "landmark"] as const;
const m = schema.paymentMethods;

export async function listMethods() {
  return db
    .select({
      id: m.id, name: m.name, kind: m.kind, icon: m.icon, active: m.active, channels: m.channels, asksReference: m.asksReference,
      payments: sql<number>`(select count(*) from ${schema.salePayments} where ${schema.salePayments.methodId} = ${m.id})`.mapWith(Number),
    })
    .from(m)
    .orderBy(asc(m.id));
}

export interface MethodInput { name: unknown; icon: unknown; channels: unknown; asksReference: unknown }

/** Valida y normaliza. Los canales son las opciones del método (p. ej. Nequi, Daviplata en Transferencia). */
export function validateMethod(input: MethodInput) {
  const name = typeof input.name === "string" ? input.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 30) throw new BizError("invalid", "El nombre debe tener entre 2 y 30 caracteres.", { field: "name" });
  const icon = typeof input.icon === "string" && (METHOD_ICONS as readonly string[]).includes(input.icon) ? input.icon : "credit-card";
  if (!Array.isArray(input.channels)) throw new BizError("invalid", "Canales no válidos.", { field: "channels" });
  const seen = new Set<string>();
  const channels: string[] = [];
  for (const raw of input.channels) {
    const c = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
    if (!c) continue;
    if (c.length > 30) throw new BizError("invalid", `El canal "${c.slice(0, 30)}…" es muy largo (máx. 30).`, { field: "channels" });
    if (seen.has(c.toLowerCase())) continue;
    seen.add(c.toLowerCase());
    channels.push(c);
  }
  if (channels.length > 12) throw new BizError("invalid", "Máximo 12 canales por método.", { field: "channels" });
  return { name, icon, channels: channels.length ? channels : null, asksReference: input.asksReference === true };
}

export async function saveMethod(actor: SessionUser, id: number | null, input: MethodInput) {
  const v = validateMethod(input);
  return db.transaction(async (tx) => {
    const [dup] = await tx.select({ id: m.id }).from(m).where(and(sql`lower(${m.name}) = ${v.name.toLowerCase()}`, id ? ne(m.id, id) : undefined));
    if (dup) throw new BizError("duplicate", `Ya existe un método llamado ${v.name}.`, { field: "name" });
    if (id === null) {
      const [row] = await tx.insert(m).values({ ...v, kind: "other", active: true }).returning({ id: m.id });
      await audit(tx, actor, "create", "method", row.id, `Creó el método de pago ${v.name}`, v);
      return { id: row.id };
    }
    const [before] = await tx.select().from(m).where(eq(m.id, id)).for("update");
    if (!before) throw new BizError("not_found", "El método de pago no existe.");
    if (before.kind === "cash" && v.channels) throw new BizError("invalid", "El efectivo no lleva canales.", { field: "channels" });
    await tx.update(m).set(v).where(eq(m.id, id));
    await audit(tx, actor, "update", "method", id, `Actualizó el método de pago ${v.name}`, {
      before: { name: before.name, icon: before.icon, channels: before.channels, asksReference: before.asksReference }, after: v,
    });
    return { id };
  });
}
