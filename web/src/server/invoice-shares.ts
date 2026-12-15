import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { can } from "@/domain/permissions";
import type { SessionUser } from "./auth";
import { BizError } from "./errors";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isShareToken = (t: string) => UUID_RE.test(t);

/** PNG: firma de 8 bytes. Solo se guardan imágenes PNG reales y de tamaño razonable. */
function isPng(b: Buffer) {
  return b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}

/** Guarda la imagen de la factura bajo un token aleatorio para poder enviarla como enlace por WhatsApp. */
export async function saveInvoiceShare(user: SessionUser, input: { token: string; saleId: number; png: Buffer }) {
  if (!can(user.role, "sale.create")) throw new BizError("forbidden", "No tienes permiso para compartir facturas.");
  if (!isShareToken(input.token)) throw new BizError("invalid", "Enlace de factura inválido.");
  if (!isPng(input.png) || input.png.length > 3_000_000) throw new BizError("invalid", "La imagen de la factura no es válida.");
  const [sale] = await db.select({ userId: schema.sales.userId }).from(schema.sales).where(eq(schema.sales.id, input.saleId));
  if (!sale) throw new BizError("not_found", "Venta no encontrada.");
  if (sale.userId !== user.id && !can(user.role, "sale.view_all")) throw new BizError("forbidden", "No puedes compartir facturas de ventas de otros cajeros.");
  const [prev] = await db.select({ saleId: schema.invoiceShares.saleId }).from(schema.invoiceShares).where(eq(schema.invoiceShares.token, input.token));
  if (prev && prev.saleId !== input.saleId) throw new BizError("invalid", "Enlace de factura inválido.");
  if (!prev) await db.insert(schema.invoiceShares).values({ token: input.token, saleId: input.saleId, userId: user.id, data: input.png });
}

export async function readInvoiceShare(token: string) {
  if (!isShareToken(token)) return null;
  const [row] = await db
    .select({ data: schema.invoiceShares.data, saleId: schema.invoiceShares.saleId, total: schema.sales.total, createdAt: schema.sales.createdAt })
    .from(schema.invoiceShares)
    .innerJoin(schema.sales, eq(schema.sales.id, schema.invoiceShares.saleId))
    .where(eq(schema.invoiceShares.token, token));
  return row ?? null;
}
