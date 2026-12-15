/** Error de negocio con código estable y mensaje para el usuario. */
export class BizError extends Error {
  constructor(public code: string, message: string, public data?: Record<string, unknown>) {
    super(message);
  }
}
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; code: string; message: string; data?: Record<string, unknown> };

export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof BizError) return { ok: false, code: e.code, message: e.message, data: e.data };
    console.error(e);
    return { ok: false, code: "generic", message: "Ocurrió un error inesperado. Intenta de nuevo." };
  }
}

/** ¿Violó un UNIQUE? Drizzle envuelve el error de Postgres en `cause`. */
export function isUniqueViolation(e: unknown): boolean {
  for (let x = e as { code?: string; cause?: unknown } | undefined, i = 0; x && i < 4; x = x.cause as typeof x, i++) {
    if (x.code === "23505") return true;
  }
  return false;
}
