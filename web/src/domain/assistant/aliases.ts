/** Alias de producto ("pan" → Pan tajado Bimbo, "pola" → la cerveza de la tienda). Reglas puras. */
export const ALIAS_MIN = 2;
export const ALIAS_MAX = 40;
export const ALIASES_MAX = 12;

/** Minúsculas, sin espacios de sobra ni repetidos (sin tildes para comparar, pero se guardan como se escriben). */
export function validateAliases(input: unknown): { ok: true; value: string[] } | { ok: false; error: string } {
  if (!Array.isArray(input)) return { ok: false, error: "Alias no válidos." };
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    if (typeof raw !== "string") return { ok: false, error: "Alias no válidos." };
    const a = raw.replace(/\s+/g, " ").trim().toLowerCase();
    if (!a) continue;
    if (a.length < ALIAS_MIN) return { ok: false, error: `Cada alias debe tener al menos ${ALIAS_MIN} letras.` };
    if (a.length > ALIAS_MAX) return { ok: false, error: `Cada alias puede tener hasta ${ALIAS_MAX} caracteres.` };
    const key = a.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(a);
  }
  if (out.length > ALIASES_MAX) return { ok: false, error: `Máximo ${ALIASES_MAX} alias por producto.` };
  return { ok: true, value: out };
}
