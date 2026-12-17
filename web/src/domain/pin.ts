/** PIN de desbloqueo de la caja: solo dígitos, de 4 a 6. Se guarda con bcrypt como la contraseña. */
export const PIN_MIN = 4;
export const PIN_MAX = 6;

export type PinCheck = { ok: true; value: string } | { ok: false; error: string };

export function validatePin(raw: unknown): PinCheck {
  const v = String(raw ?? "").trim();
  if (!/^\d+$/.test(v)) return { ok: false, error: "El PIN solo puede tener números." };
  if (v.length < PIN_MIN || v.length > PIN_MAX) return { ok: false, error: `El PIN debe tener de ${PIN_MIN} a ${PIN_MAX} dígitos.` };
  if (/^(\d)\1+$/.test(v)) return { ok: false, error: "Ese PIN es muy fácil de adivinar: no repitas el mismo número." };
  if ("0123456789".includes(v) || "9876543210".includes(v)) return { ok: false, error: "Ese PIN es muy fácil de adivinar: evita números seguidos." };
  return { ok: true, value: v };
}

/**
 * Minutos sin actividad en Vender o Caja antes de pausar la caja sola.
 * No hay tabla de ajustes de la tienda todavía: es una constante (pendiente hacerlo configurable por el admin).
 */
export const AUTO_LOCK_MINUTES = 5;

/** PIN de los usuarios de demostración (solo se muestra con DEMO_LOGIN=true). Quitar con el modo demo. */
export const DEMO_PIN = "2580";
