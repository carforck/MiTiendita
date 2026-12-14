/**
 * Clientes: normalización y validación puras (sin BD). Se usan en el servidor (fuente de verdad)
 * y en el formulario del navegador para mostrar errores antes de enviar.
 *
 * Documento (CC/NIT): se quitan espacios y puntos ("1.020.304.050" → "1020304050").
 *  - Base de 5 a 10 dígitos (CC, o NIT sin dígito de verificación).
 *  - NIT con dígito de verificación: "900123456-8". El DV se comprueba con el algoritmo de la DIAN.
 *  - La unicidad se evalúa sobre la base: "900123456" y "900123456-8" son el mismo documento.
 * Celular: solo dígitos, 7 a 15; un prefijo "+57" delante de un celular de 10 dígitos se quita.
 * Email: recortado y en minúsculas.
 */
export const NAME_MIN = 2;
export const NAME_MAX = 120;
export const EMAIL_MAX = 254;

export interface CustomerInput {
  name: string;
  docId?: string | null;
  phone?: string | null;
  email?: string | null;
}
export interface CustomerData {
  name: string;
  docId: string | null;
  phone: string | null;
  email: string | null;
}
export type CustomerField = keyof CustomerData;
export type CustomerErrors = Partial<Record<CustomerField, string>>;
export type CustomerValidation = { ok: true; data: CustomerData } | { ok: false; errors: CustomerErrors };

const blank = (s: string | null | undefined) => (s ?? "").trim() === "";

export function normalizeName(s: string): string {
  return s.normalize("NFC").trim().replace(/\s+/g, " ");
}

/** Quita espacios y puntos; unifica guiones. No valida. Vacío → null. */
export function normalizeDocId(s: string | null | undefined): string | null {
  if (blank(s)) return null;
  return s!.trim().replace(/[\s.]/g, "").replace(/[‐-―−]/g, "-");
}

/** Parte del documento antes del guion (para unicidad CC/NIT con o sin DV). */
export function docBase(doc: string): string {
  return doc.split("-")[0];
}

const NIT_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

/** Dígito de verificación del NIT (DIAN, módulo 11). */
export function nitCheckDigit(base: string): number {
  if (!/^\d{1,15}$/.test(base)) throw new Error("NIT inválido");
  const digits = base.split("").reverse();
  const sum = digits.reduce((acc, d, i) => acc + Number(d) * NIT_WEIGHTS[i], 0);
  const r = sum % 11;
  return r > 1 ? 11 - r : r;
}

/** Devuelve el mensaje de error del documento normalizado, o null si es válido. */
export function docIdError(doc: string): string | null {
  const m = /^(\d+)(?:-(\d))?$/.exec(doc);
  if (!m) return "El documento solo lleva números (NIT con guion y dígito de verificación, ej. 900123456-8).";
  if (m[1].length < 5 || m[1].length > 10) return "El documento debe tener entre 5 y 10 dígitos.";
  if (m[2] !== undefined && nitCheckDigit(m[1]) !== Number(m[2])) {
    return `El dígito de verificación no coincide: para ${m[1]} es ${nitCheckDigit(m[1])}.`;
  }
  return null;
}

/** Solo dígitos; quita +57 de un celular colombiano escrito con indicativo. Vacío → null. */
export function normalizePhone(s: string | null | undefined): string | null {
  if (blank(s)) return null;
  const compact = s!.trim().replace(/[\s().-]/g, "");
  const digits = compact.replace(/\D/g, "");
  return /^(\+57|0057)3\d{9}$/.test(compact) ? digits.slice(-10) : digits;
}

export function normalizeEmail(s: string | null | undefined): string | null {
  if (blank(s)) return null;
  return s!.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/**
 * Normaliza y valida. `currentDocId`: documento guardado del cliente que se edita; si no cambia,
 * no se revalida el formato (datos anteriores a esta regla siguen siendo editables).
 */
export function validateCustomer(input: CustomerInput, opts: { currentDocId?: string | null } = {}): CustomerValidation {
  const errors: CustomerErrors = {};
  const name = normalizeName(String(input.name ?? ""));
  const docId = normalizeDocId(input.docId);
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);

  if (name.length < NAME_MIN) errors.name = "Escribe el nombre del cliente (mínimo 2 caracteres).";
  else if (name.length > NAME_MAX) errors.name = `El nombre admite máximo ${NAME_MAX} caracteres.`;

  if (docId !== null && docId !== (opts.currentDocId ?? null)) {
    const e = docIdError(docId);
    if (e) errors.docId = e;
  }
  if (phone !== null && (phone.length < 7 || phone.length > 15)) errors.phone = "El celular debe tener entre 7 y 15 dígitos.";
  if (email !== null && (email.length > EMAIL_MAX || !EMAIL_RE.test(email))) errors.email = "Escribe un correo válido, ej. nombre@correo.com.";

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data: { name, docId, phone, email } };
}

/** Campos que cambiaron entre dos versiones (para auditoría). */
export function changedFields(before: CustomerData, after: CustomerData): CustomerField[] {
  return (["name", "docId", "phone", "email"] as const).filter((k) => before[k] !== after[k]);
}

/** Iniciales para el avatar: "María Rodríguez" → "MR"; "Restaurante El Fogón" → "RE". */
export function initials(name: string): string {
  const words = normalizeName(name).split(" ").filter((w) => /\p{L}|\d/u.test(w));
  const first = (w: string) => (w.match(/[\p{L}\d]/u)?.[0] ?? "").toUpperCase();
  return (words.slice(0, 2).map(first).join("") || "?").slice(0, 2);
}

/** Término de búsqueda: texto (nombre) y dígitos (documento/celular, sin puntos ni espacios). */
export function searchTerms(q: string | null | undefined): { text: string; digits: string } | null {
  const text = normalizeName(String(q ?? "")).slice(0, 80);
  if (text === "") return null;
  const compact = text.replace(/[\s.()+-]/g, "");
  return { text, digits: /^\d+$/.test(compact) ? compact : "" };
}
