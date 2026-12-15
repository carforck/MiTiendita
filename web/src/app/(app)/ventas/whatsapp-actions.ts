"use server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAction } from "@/server/auth";
import { BizError, run } from "@/server/errors";
import { audit } from "@/server/audit";
import { sendInvoiceImage } from "@/server/whatsapp";
import { saveInvoiceShare } from "@/server/invoice-shares";
import { can } from "@/domain/permissions";
import { normalizePhone } from "@/domain/customers";
import { formatMoney } from "@/domain/money";
import { STORE_NAME, waNumber } from "@/lib/brand";

/** Envía la imagen de la factura (PNG generado en el navegador) al WhatsApp del cliente. */
export async function sendInvoiceWhatsAppAction(fd: FormData) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const saleId = Number(fd.get("saleId"));
    const phone = normalizePhone(String(fd.get("phone") ?? "")) ?? "";
    const png = fd.get("image");
    if (!(png instanceof Blob) || png.type !== "image/png" || png.size > 5_000_000) throw new BizError("invalid", "La imagen de la factura no es válida.");
    if (phone.length < 10 || phone.length > 15) throw new BizError("invalid", "Revisa el número de WhatsApp del cliente.");
    const [sale] = await db.select({ id: schema.sales.id, userId: schema.sales.userId, total: schema.sales.total, customerName: schema.sales.customerName }).from(schema.sales).where(eq(schema.sales.id, saleId));
    if (!sale) throw new BizError("not_found", "Venta no encontrada.");
    if (sale.userId !== u.id && !can(u.role, "sale.view_all")) throw new BizError("forbidden", "No puedes enviar facturas de ventas de otros cajeros.");

    const name = String(fd.get("name") ?? "").trim() || sale.customerName;
    const to = waNumber(phone);
    const r = await sendInvoiceImage({
      to, png, filename: `factura-${sale.id}.png`,
      caption: `Factura de venta #${sale.id} · ${STORE_NAME} · ${formatMoney(sale.total)}`,
      vars: [name.split(" ")[0] || "cliente", `#${sale.id}`, formatMoney(sale.total)],
    });
    await db.transaction((tx) => audit(tx, u, "send", "sale", sale.id, `Envió la factura #${sale.id} por WhatsApp al ${phone}`, { to, messageId: r.messageId, via: r.via }));
    return r;
  });
}

/** Sube la imagen de la factura para enviarla como enlace (/f/<token>) en el chat de WhatsApp del cliente. */
export async function shareInvoiceAction(fd: FormData) {
  return run(async () => {
    const u = await requireAction("sale.create");
    const png = fd.get("image");
    if (!(png instanceof Blob)) throw new BizError("invalid", "La imagen de la factura no es válida.");
    await saveInvoiceShare(u, { token: String(fd.get("token") ?? ""), saleId: Number(fd.get("saleId")), png: Buffer.from(await png.arrayBuffer()) });
    return null;
  });
}
