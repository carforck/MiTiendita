/**
 * Ventas en espera: el cajero aparta el carrito (con su cliente) para atender a otro y lo retoma después.
 * Viven en el navegador (localStorage), cada una con su dueño, igual que el carrito actual: otro cajero no las ve.
 * Cada una conserva su checkoutId: si un cobro alcanzó a registrarse, reintentarlo no duplica la venta (R16).
 */
export interface HeldCart<L> {
  id: string; // checkoutId del carrito apartado
  owner: string;
  lines: L[];
  customerId: number | null;
  at: number; // cuándo se puso en espera (ms)
}

export const HELD_MAX = 12;

/** Lee lo guardado sin confiar en el formato (puede venir de una versión vieja o estar dañado). */
export function parseHeld<L>(raw: string | null): HeldCart<L>[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((h): h is HeldCart<L> =>
      !!h && typeof h.id === "string" && typeof h.owner === "string" && Array.isArray(h.lines) && h.lines.length > 0 && typeof h.at === "number");
  } catch {
    return [];
  }
}

export const heldOf = <L>(all: HeldCart<L>[], owner: string) => all.filter((h) => h.owner === owner).sort((a, b) => a.at - b.at);

/** Aparta un carrito. Error si está vacío o si el cajero ya tiene el máximo en espera. */
export function holdCart<L>(all: HeldCart<L>[], cart: HeldCart<L>): { ok: true; all: HeldCart<L>[] } | { ok: false; error: "vacio" | "maximo" } {
  if (cart.lines.length === 0) return { ok: false, error: "vacio" };
  const rest = all.filter((h) => h.id !== cart.id);
  if (heldOf(rest, cart.owner).length >= HELD_MAX) return { ok: false, error: "maximo" };
  return { ok: true, all: [...rest, cart] };
}

/** Saca una venta en espera para retomarla (solo si es del mismo cajero). */
export function takeHeld<L>(all: HeldCart<L>[], id: string, owner: string): { cart: HeldCart<L> | null; all: HeldCart<L>[] } {
  const cart = all.find((h) => h.id === id && h.owner === owner) ?? null;
  return { cart, all: cart ? all.filter((h) => h !== cart) : all };
}
