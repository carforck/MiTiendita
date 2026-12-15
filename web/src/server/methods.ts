import "server-only";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { audit } from "./audit";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";
import { toWebp } from "./image-processing";

export const METHOD_ICONS = ["banknote", "credit-card", "smartphone", "landmark"] as const;
const m = schema.paymentMethods;

export async function listMethods() {
  return db
    .select({
      id: m.id, name: m.name, kind: m.kind, icon: m.icon, active: m.active, channels: m.channels, asksReference: m.asksReference,
      payKey: m.payKey, payHolder: m.payHolder, qrAt: m.qrAt,
      payments: sql<number>`(select count(*) from sale_payments sp where sp.method_id = "payment_methods"."id")`.mapWith(Number),
    })
    .from(m)
    .orderBy(asc(m.id));
}

export interface MethodInput { name: unknown; icon: unknown; channels: unknown; asksReference: unknown; payKey?: unknown; payHolder?: unknown }

/** Texto corto opcional (llave, cuenta, titular): limpio, ≤ max, sin caracteres raros. */
function optionalText(v: unknown, max: number, field: string, label: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new BizError("invalid", `${label} no válido.`, { field });
  const t = v.trim().replace(/\s+/g, " ");
  if (!t) return null;
  if (t.length > max) throw new BizError("invalid", `${label}: máximo ${max} caracteres.`, { field });
  if (!/^[\p{L}\p{N} @.\-_+#&'/()]+$/u.test(t)) throw new BizError("invalid", `${label} solo admite letras, números y @ . - _ + # & / ( ).`, { field });
  return t;
}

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
  const payKey = optionalText(input.payKey, 60, "payKey", "La llave o número de cuenta");
  const payHolder = optionalText(input.payHolder, 60, "payHolder", "El titular");
  return { name, icon, channels: channels.length ? channels : null, asksReference: input.asksReference === true, payKey, payHolder };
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
    if (before.kind === "cash" && (v.payKey || v.payHolder)) throw new BizError("invalid", "El efectivo no lleva datos de transferencia.", { field: "payKey" });
    await tx.update(m).set(v).where(eq(m.id, id));
    await audit(tx, actor, "update", "method", id, `Actualizó el método de pago ${v.name}`, {
      before: { name: before.name, icon: before.icon, channels: before.channels, asksReference: before.asksReference, payKey: before.payKey, payHolder: before.payHolder }, after: v,
    });
    return { id };
  });
}

/* ───────────── QR de cobro (imagen que sube el dueño; se le muestra al cliente al cobrar) ───────────── */

export const QR_SIZE = 900; // px del lado mayor: nítido a pantalla completa y fácil de escanear

/** Guarda (o reemplaza) el QR del método. Misma validación de tipo y tamaño que las fotos de producto. */
export async function saveMethodQr(user: SessionUser, methodId: number, input: Buffer) {
  const data = await toWebp(input, { size: QR_SIZE, square: false, quality: 92 });
  return db.transaction(async (tx) => {
    const [x] = await tx.select({ name: m.name, kind: m.kind, qrAt: m.qrAt }).from(m).where(eq(m.id, methodId)).for("update");
    if (!x) throw new BizError("not_found", "El método de pago no existe.");
    if (x.kind === "cash") throw new BizError("invalid", "El efectivo no lleva QR.");
    await tx.insert(schema.paymentMethodQr).values({ methodId, mime: "image/webp", data })
      .onConflictDoUpdate({ target: schema.paymentMethodQr.methodId, set: { mime: "image/webp", data, updatedAt: sql`now()` } });
    const [r] = await tx.update(m).set({ qrAt: sql`now()` }).where(eq(m.id, methodId)).returning({ qrAt: m.qrAt });
    await audit(tx, user, "update", "method", methodId, `${x.qrAt ? "Cambió" : "Agregó"} el QR de cobro de ${x.name}`, { qr: true, bytes: data.length });
    return { qrAt: r.qrAt };
  });
}

export async function removeMethodQr(user: SessionUser, methodId: number) {
  return db.transaction(async (tx) => {
    const [x] = await tx.select({ name: m.name }).from(m).where(eq(m.id, methodId)).for("update");
    if (!x) throw new BizError("not_found", "El método de pago no existe.");
    await tx.delete(schema.paymentMethodQr).where(eq(schema.paymentMethodQr.methodId, methodId));
    await tx.update(m).set({ qrAt: null }).where(eq(m.id, methodId));
    await audit(tx, user, "update", "method", methodId, `Quitó el QR de cobro de ${x.name}`, { qr: false });
    return { qrAt: null };
  });
}

export async function readMethodQr(methodId: number) {
  const [img] = await db.select({ mime: schema.paymentMethodQr.mime, data: schema.paymentMethodQr.data })
    .from(schema.paymentMethodQr).where(eq(schema.paymentMethodQr.methodId, methodId));
  return img ?? null;
}
