/**
 * Datos del desarrollador que salen en el pie de cada factura (impresa y enviada por WhatsApp).
 * El teléfono se toma de NEXT_PUBLIC_VENDOR_PHONE (web/.env.local); si está vacío, el pie no muestra teléfono.
 */
export const VENDOR = {
  name: "Vanttage",
  site: "vanttagetech.com",
  phone: process.env.NEXT_PUBLIC_VENDOR_PHONE ?? "",
};

export const STORE_NAME = "MiTiendita";

/** 3001234567 → "300 123 4567"; otros formatos se dejan como vienen. */
export function formatPhone(p: string): string {
  const d = p.replace(/\D/g, "");
  if (d.length === 10) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
  if (d.length === 12 && d.startsWith("57")) return `+57 ${formatPhone(d.slice(2))}`;
  return p;
}

/** Número para wa.me: un celular colombiano de 10 dígitos recibe el indicativo 57. */
export function waNumber(p: string): string {
  const d = p.replace(/\D/g, "");
  return d.length === 10 && d.startsWith("3") ? `57${d}` : d;
}
