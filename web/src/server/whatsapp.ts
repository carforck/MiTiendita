import "server-only";
import { BizError } from "./errors";

/**
 * Envío de la factura como IMAGEN por la API oficial de WhatsApp (WhatsApp Business Cloud API de Meta).
 *
 * Variables (web/.env.local):
 *   WHATSAPP_TOKEN            token de acceso (usuario del sistema de Meta Business, permanente)
 *   WHATSAPP_PHONE_NUMBER_ID  "Phone number ID" del número de la tienda (no es el número en sí)
 *   WHATSAPP_TEMPLATE         opcional: plantilla aprobada con encabezado de IMAGEN (ver abajo)
 *   WHATSAPP_TEMPLATE_LANG    idioma de la plantilla (por defecto "es")
 *   WHATSAPP_TEMPLATE_VARS    cuántas variables tiene el cuerpo: {{1}} nombre, {{2}} nº factura, {{3}} total (por defecto 0)
 *   WHATSAPP_API_URL          por defecto https://graph.facebook.com/v23.0
 *
 * Regla de WhatsApp: a un cliente que no le ha escrito a la tienda en las últimas 24 h solo se le puede
 * escribir con una plantilla aprobada. Con WHATSAPP_TEMPLATE la factura va como encabezado de la plantilla
 * (siempre llega); sin plantilla se envía como imagen suelta, que solo llega dentro de esa ventana de 24 h.
 */
const API = () => (process.env.WHATSAPP_API_URL ?? "https://graph.facebook.com/v23.0").replace(/\/$/, "");

export function whatsappEnabled(): boolean {
  return !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

type MetaError = { error?: { message?: string; code?: number; error_data?: { details?: string } } };

async function call<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${API()}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, ...init.headers },
    signal: AbortSignal.timeout(20_000),
  }).catch(() => { throw new BizError("whatsapp", "No hubo conexión con WhatsApp. Revisa el internet e intenta de nuevo."); });
  const body = (await res.json().catch(() => ({}))) as T & MetaError;
  if (!res.ok || body.error) throw new BizError("whatsapp", explain(body.error), { meta: body.error ?? null });
  return body;
}

/** Errores de Meta más comunes, dichos para el cajero. */
function explain(e: MetaError["error"]): string {
  switch (e?.code) {
    case 190: return "El token de WhatsApp venció o no es válido. Hay que renovarlo en Meta Business.";
    case 131030: return "Ese número no está autorizado en la cuenta de prueba de WhatsApp. Agrégalo en Meta o usa el número de producción.";
    case 131026: return "Ese número no tiene WhatsApp o no puede recibir mensajes.";
    case 131047: return "Han pasado más de 24 h desde que el cliente escribió: hace falta una plantilla aprobada (WHATSAPP_TEMPLATE).";
    case 132001: return "La plantilla de WhatsApp no existe o no está aprobada en ese idioma.";
    case 100: return `WhatsApp rechazó la solicitud: ${e?.error_data?.details ?? e?.message ?? "parámetros inválidos"}.`;
    default: return `WhatsApp no aceptó el envío${e?.message ? `: ${e.message}` : "."}`;
  }
}

export async function sendInvoiceImage(input: {
  to: string; // con indicativo, solo dígitos (573001234567)
  png: Blob;
  filename: string;
  caption: string;
  vars: string[]; // [nombre, nº factura, total] para las variables de la plantilla
}): Promise<{ messageId: string; via: "template" | "image" }> {
  if (!whatsappEnabled()) throw new BizError("whatsapp_off", "El envío directo por WhatsApp no está configurado.");

  // 1) Subir la imagen a WhatsApp
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", "image/png");
  form.append("file", input.png, input.filename);
  const media = await call<{ id: string }>("media", { method: "POST", body: form });

  // 2) Enviarla: como encabezado de la plantilla, o como imagen con pie de foto
  const template = process.env.WHATSAPP_TEMPLATE;
  const nVars = Math.max(0, Math.min(3, Number(process.env.WHATSAPP_TEMPLATE_VARS ?? 0) || 0));
  const message = template
    ? {
        type: "template",
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG ?? "es" },
          components: [
            { type: "header", parameters: [{ type: "image", image: { id: media.id } }] },
            ...(nVars ? [{ type: "body", parameters: input.vars.slice(0, nVars).map((text) => ({ type: "text", text })) }] : []),
          ],
        },
      }
    : { type: "image", image: { id: media.id, caption: input.caption } };

  const sent = await call<{ messages?: { id: string }[] }>("messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: input.to, ...message }),
  });
  return { messageId: sent.messages?.[0]?.id ?? "", via: template ? "template" : "image" };
}
