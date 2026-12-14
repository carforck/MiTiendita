/**
 * Límite de intentos de login en memoria (ventana deslizante).
 * Lógica pura y reloj inyectable para poder probarla; sin `server-only` para que vitest la importe.
 * Nota: vive en la memoria de UN proceso. Con varias instancias habría que pasarlo a Postgres/Redis.
 */

export interface LoginLimiterOptions {
  maxPerEmail?: number;
  maxPerIp?: number;
  windowMs?: number;
  /** Tope de claves guardadas para no crecer sin límite ante un ataque con muchos correos/IPs. */
  maxKeys?: number;
  now?: () => number;
}

export type LimitCheck = { allowed: true } | { allowed: false; retryAfterMs: number };

/** Mismo mensaje para bloqueo por correo o por IP: no revela cuál se disparó ni si el correo existe. */
export const LOCKED_MESSAGE = "Demasiados intentos fallidos. Espera unos minutos e intenta de nuevo.";

export class SlidingWindow {
  private hits = new Map<string, number[]>();
  constructor(private limit: number, private windowMs: number, private maxKeys: number, private now: () => number) {}

  private recent(key: string, t: number): number[] {
    const arr = this.hits.get(key);
    if (!arr) return [];
    const from = t - this.windowMs;
    const kept = arr.filter((x) => x > from);
    if (kept.length === 0) this.hits.delete(key);
    else if (kept.length !== arr.length) this.hits.set(key, kept);
    return kept;
  }

  check(key: string): LimitCheck {
    const t = this.now();
    const r = this.recent(key, t);
    if (r.length < this.limit) return { allowed: true };
    // Se libera cuando el fallo más antiguo que cuenta sale de la ventana
    return { allowed: false, retryAfterMs: Math.max(0, r[r.length - this.limit] + this.windowMs - t) };
  }

  hit(key: string) {
    const t = this.now();
    const r = this.recent(key, t);
    r.push(t);
    this.hits.delete(key); // reinserta al final: el Map queda ordenado por actividad reciente
    this.hits.set(key, r.slice(-this.limit));
    while (this.hits.size > this.maxKeys) {
      const oldest = this.hits.keys().next().value;
      if (oldest === undefined) break;
      this.hits.delete(oldest);
    }
  }

  /** Quita el intento más reciente (para devolver una reserva que terminó bien). */
  unhit(key: string) {
    const arr = this.hits.get(key);
    if (!arr) return;
    arr.pop();
    if (arr.length === 0) this.hits.delete(key);
  }

  reset(key: string) {
    this.hits.delete(key);
  }

  get size() {
    return this.hits.size;
  }
}

export function createLoginLimiter(opts: LoginLimiterOptions = {}) {
  const now = opts.now ?? Date.now;
  const windowMs = opts.windowMs ?? 15 * 60_000;
  const maxKeys = opts.maxKeys ?? 10_000;
  const byEmail = new SlidingWindow(opts.maxPerEmail ?? 5, windowMs, maxKeys, now);
  const byIp = new SlidingWindow(opts.maxPerIp ?? 20, windowMs, maxKeys, now);
  const ek = (email: string) => email.trim().toLowerCase();

  const check = (email: string, ip: string): LimitCheck => {
    const a = byEmail.check(ek(email));
    const b = byIp.check(ip);
    if (a.allowed && b.allowed) return { allowed: true };
    return { allowed: false, retryAfterMs: Math.max(a.allowed ? 0 : a.retryAfterMs, b.allowed ? 0 : b.retryAfterMs) };
  };

  return {
    /** Solo consulta, sin registrar nada. */
    check,
    /**
     * Comprueba y RESERVA el intento en un solo paso síncrono, antes de verificar la contraseña:
     * así N peticiones en paralelo no pasan todas la comprobación mientras bcrypt trabaja.
     * Si está bloqueado no se registra nada (no se alarga el bloqueo) y no se debe consultar la BD.
     */
    attempt(email: string, ip: string): LimitCheck {
      const c = check(email, ip);
      if (c.allowed) {
        byEmail.hit(ek(email));
        byIp.hit(ip);
      }
      return c;
    },
    /** Login exitoso: limpia el contador del correo y devuelve la reserva de la IP. */
    success(email: string, ip: string) {
      byEmail.reset(ek(email));
      byIp.unhit(ip);
    },
    get sizes() {
      return { email: byEmail.size, ip: byIp.size };
    },
  };
}
export type LoginLimiter = ReturnType<typeof createLoginLimiter>;

/** Instancia compartida del proceso (sobrevive a recargas en caliente de `next dev`). */
const g = globalThis as unknown as { mtLoginLimiter?: LoginLimiter; mtHelpLimiter?: LoginLimiter };
export const loginLimiter: LoginLimiter = (g.mtLoginLimiter ??= createLoginLimiter());
/** Solicitudes de "olvidé mi contraseña" (evita llenar la auditoría con spam). */
export const helpLimiter: LoginLimiter = (g.mtHelpLimiter ??= createLoginLimiter());

/** IP del cliente a partir de las cabeceras del proxy; valor fijo si no hay ninguna. */
export function clientIp(h: { get(name: string): string | null }): string {
  const xff = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return xff || h.get("x-real-ip")?.trim() || "desconocida";
}
