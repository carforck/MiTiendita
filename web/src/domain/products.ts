/**
 * Reglas puras del catálogo de productos y categorías (sin BD ni Next).
 * Dinero en céntimos (R01). El precio de venta incluye IVA.
 */
import type { Cents } from "./money";

export const TAX_RATES = [0, 5, 19] as const;

/** Íconos permitidos en productos y categorías (nombres lucide; el dibujo vive en components/icons.tsx). */
export const CATALOG_ICONS = [
  "package", "shopping-basket", "wheat", "bean", "nut", "droplet", "candy", "lollipop", "salad", "soup", "cooking-pot", "coffee", "milk", "egg",
  "egg-fried", "cheese", "ice-cream-cone", "ice-cream-bowl", "popsicle", "cup-soda", "glass-water", "citrus", "beer", "wine", "bottle-wine",
  "popcorn", "cookie", "cake-slice", "sandwich", "croissant", "donut", "pizza", "hamburger", "apple", "banana", "cherry", "grape", "carrot",
  "leaf", "sprout", "beef", "drumstick", "ham", "fish", "snowflake", "sparkles", "spray-can", "washing-machine", "brush-cleaning", "droplets",
  "scroll", "bath", "toothbrush", "baby", "pill", "bandage", "paw-print", "flame", "battery", "lightbulb", "cigarette", "smartphone", "ticket",
  "newspaper", "pencil", "gift", "tag",
] as const;
export type CatalogIcon = (typeof CATALOG_ICONS)[number];
export const isCatalogIcon = (n: string): n is CatalogIcon => (CATALOG_ICONS as readonly string[]).includes(n);

/** Paleta de categorías (claves de TINT en components/icons.tsx). */
export const CATEGORY_COLORS = ["blue", "green", "red", "orange", "amber", "pink", "purple", "teal", "indigo", "gray"] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];
export const isCategoryColor = (c: string): c is CategoryColor => (CATEGORY_COLORS as readonly string[]).includes(c);
export type TaxRate = (typeof TAX_RATES)[number];
export const MAX_PRICE_CENTS: Cents = 99_999_999_99; // mismo tope que una venta (R03)
export const MAX_STOCK = 1_000_000;

export interface ProductInput {
  code: string;
  name: string;
  categoryId: number;
  icon: string | null; // null → se usa el de la categoría
  price: Cents | null; // null = no se pudo leer el número
  cost: Cents | null;
  taxRate: number;
  minStock: number;
  active: boolean;
}
export type ProductField = "code" | "name" | "categoryId" | "icon" | "price" | "cost" | "taxRate" | "minStock" | "active" | "initialStock";
export type FieldErrors = Partial<Record<ProductField, string>>;
export type Validated<T> = { ok: true; value: T; warnings: string[] } | { ok: false; errors: FieldErrors };

/**
 * REGLA DE CÓDIGOS (una sola para pistola, cámara, buscador, formulario y servidor):
 * - Lo que identifica un código son solo sus LETRAS y DÍGITOS (A-Z, 0-9), sin distinguir mayúsculas.
 * - Todo lo demás es separador visual y se ignora al comparar: espacios, guiones, puntos, barras,
 *   guion bajo, comillas, etc. ("7702 001 040 107" = "7702-0010-40107" = "7702001040107";
 *   " qr-prueba-001 " = "QR-PRUEBA-001"). Ningún símbolo de tienda (EAN, UPC, Code128 de góndola,
 *   QR internos) usa esos caracteres para distinguir dos productos.
 * - Las letras con tilde/ñ no existen en códigos de barras: se descartan como cualquier otro símbolo.
 * Consecuencia: "A-1" y "A1" son el mismo código (no pueden registrarse los dos).
 * En la base se guarda el código como se escribió (ver `cleanCode`) y se compara con esta clave;
 * en SQL: regexp_replace(upper(code), '[^A-Z0-9]', '', 'g').
 */
export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, "");
}
/** Forma en que se GUARDA el código: recortado, en mayúsculas y sin espacios (conserva . _ - para mostrarlo como en la etiqueta). */
export function cleanCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}
/**
 * Claves con las que un código puede estar guardado: la normalizada y, si es un UPC-A (12 dígitos)
 * o un EAN-13 que empieza por 0, también su equivalente (UPC-A = EAN-13 con un 0 delante).
 */
export function codeKeys(code: string): string[] {
  const n = normalizeCode(code);
  if (/^\d{12}$/.test(n)) return [n, "0" + n];
  if (/^0\d{12}$/.test(n)) return [n, n.slice(1)];
  return n ? [n] : [];
}
/** ¿Es el mismo código? Compara normalizado (ver la regla arriba) y UPC-A = EAN-13 con 0 delante. */
export function sameCode(a: string, b: string): boolean {
  const key = (c: string) => { const n = normalizeCode(c); return /^0\d{12}$/.test(n) ? n.slice(1) : n; };
  const ka = key(a);
  return ka !== "" && ka === key(b);
}
/** Código guardado: empieza por letra o dígito; letras, dígitos, punto, guion o guion bajo (máx. 40). */
export const CODE_RE = /^[A-Z0-9][A-Z0-9._-]{0,39}$/;

/** Colapsa espacios repetidos y recorta. */
export function normalizeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

export function isTaxRate(n: number): n is TaxRate {
  return (TAX_RATES as readonly number[]).includes(n);
}

const isMoney = (c: Cents | null): c is Cents => c !== null && Number.isSafeInteger(c) && c >= 0 && c <= MAX_PRICE_CENTS;

/**
 * Valida y normaliza un producto. `isIcon` decide qué íconos existen (vive en la capa de UI).
 * Advertencia (no error) si el precio queda por debajo del costo.
 */
export function validateProduct(input: ProductInput, isIcon: (n: string) => boolean = isCatalogIcon): Validated<ProductInput> {
  const errors: FieldErrors = {};
  const code = cleanCode(input.code ?? "");
  const name = normalizeName(input.name ?? "");
  if (!code) errors.code = "Escribe el código o escanéalo.";
  else if (!CODE_RE.test(code)) errors.code = "Solo letras, números, punto o guion (máx. 40).";
  if (name.length < 2) errors.name = "El nombre debe tener al menos 2 caracteres.";
  else if (name.length > 120) errors.name = "El nombre es muy largo (máx. 120).";
  if (!Number.isInteger(input.categoryId) || input.categoryId <= 0) errors.categoryId = "Elige una categoría.";
  if (input.icon !== null && !isIcon(input.icon)) errors.icon = "Ícono no válido.";
  if (!isMoney(input.price)) errors.price = "Precio no válido (debe ser 0 o más).";
  if (!isMoney(input.cost)) errors.cost = "Costo no válido (debe ser 0 o más).";
  if (!isTaxRate(input.taxRate)) errors.taxRate = "El IVA debe ser 0, 5 o 19 %.";
  if (!Number.isInteger(input.minStock) || input.minStock < 0 || input.minStock > MAX_STOCK) errors.minStock = "El stock mínimo debe ser un entero de 0 o más.";
  if (input.active && isMoney(input.price) && input.price === 0) errors.active = "Un producto activo necesita precio de venta mayor a 0.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { ...input, code, name }, warnings: priceWarnings(input.price!, input.cost!) };
}

/** Stock inicial del alta: entero entre 0 y MAX_STOCK. */
export function validateInitialStock(n: number): string | null {
  return Number.isInteger(n) && n >= 0 && n <= MAX_STOCK ? null : "El stock inicial debe ser un entero de 0 o más.";
}

export function priceWarnings(price: Cents, cost: Cents): string[] {
  return price > 0 && price < cost ? ["El precio de venta está por debajo del costo: venderías con pérdida."] : [];
}

/** Margen bruto sobre el precio de venta (IVA incluido), igual que el reporte de margen. null si no hay precio. */
export function marginPct(price: Cents, cost: Cents): number | null {
  if (!Number.isFinite(price) || !Number.isFinite(cost) || price <= 0) return null;
  return Math.round(((price - cost) / price) * 1000) / 10;
}

/** IVA contenido en un precio que ya lo incluye. */
export function taxIncluded(price: Cents, rate: number): Cents {
  return rate > 0 ? Math.round((price * rate) / (100 + rate)) : 0;
}

export type StockLevel = "ok" | "low" | "out";
export function stockLevel(stock: number, minStock: number): StockLevel {
  return stock <= 0 ? "out" : stock <= minStock ? "low" : "ok";
}

/** Campos de precio que requieren `product.price`. */
export const PRICE_FIELDS = ["price", "cost", "taxRate"] as const;
export type PriceFields = Pick<ProductInput, (typeof PRICE_FIELDS)[number]>;

/** Qué campos de precio cambian entre la versión guardada y la nueva. */
export function changedPriceFields(before: PriceFields, after: PriceFields): (keyof PriceFields)[] {
  return PRICE_FIELDS.filter((k) => before[k] !== after[k]);
}

/** Diferencias entre dos objetos planos (para la auditoría antes/después). */
export function diff<T extends object>(before: T, after: T, keys: readonly (keyof T)[]) {
  const b: Partial<T> = {};
  const a: Partial<T> = {};
  for (const k of keys) {
    if (before[k] !== after[k]) {
      b[k] = before[k];
      a[k] = after[k];
    }
  }
  return { changed: Object.keys(a) as (keyof T)[], before: b, after: a };
}

/** Categoría: nombre único (se compara sin mayúsculas ni tildes), ícono y color de la paleta. */
export interface CategoryInput {
  name: string;
  icon: string;
  color: string;
}
export function validateCategory(
  input: CategoryInput,
  isIcon: (n: string) => boolean = isCatalogIcon,
  isColor: (c: string) => boolean = isCategoryColor,
): Validated<CategoryInput> | { ok: false; errors: Partial<Record<keyof CategoryInput, string>> } {
  const errors: Partial<Record<keyof CategoryInput, string>> = {};
  const name = normalizeName(input.name ?? "");
  if (name.length < 2) errors.name = "El nombre debe tener al menos 2 caracteres.";
  else if (name.length > 60) errors.name = "El nombre es muy largo (máx. 60).";
  if (!isIcon(input.icon)) errors.icon = "Elige un ícono.";
  if (!isColor(input.color)) errors.color = "Elige un color.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, icon: input.icon, color: input.color }, warnings: [] };
}

/** Clave para detectar nombres duplicados: "Lácteos " y "lacteos" son el mismo. */
export function nameKey(name: string): string {
  return normalizeName(name).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Búsqueda del listado: por nombre (sin tildes) o por código. */
export function matchesQuery(p: { name: string; code: string }, query: string): boolean {
  const q = nameKey(query);
  if (!q) return true;
  return nameKey(p.name).includes(q) || codeIncludes(p.code, query);
}

/** ¿El código contiene lo buscado? Ambos normalizados: "7702-001" encuentra "7702001040107". */
export function codeIncludes(code: string, query: string): boolean {
  const q = normalizeCode(query);
  return q !== "" && normalizeCode(code).includes(q);
}
