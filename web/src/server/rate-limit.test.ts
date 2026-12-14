import { describe, expect, it } from "vitest";
import { clientIp, createLoginLimiter, SlidingWindow } from "./rate-limit";

const MIN = 60_000;
function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("límite de intentos de login", () => {
  it("bloquea el correo al 6.º intento dentro de 15 min (5 permitidos)", () => {
    const c = clock();
    const l = createLoginLimiter({ now: c.now });
    for (let i = 0; i < 5; i++) expect(l.attempt("ana@x.co", "1.1.1.1").allowed).toBe(true);
    const r = l.attempt("ana@x.co", "1.1.1.1");
    expect(r.allowed).toBe(false);
    if (!r.allowed) expect(r.retryAfterMs).toBe(15 * MIN);
  });

  it("normaliza el correo: mayúsculas y espacios cuentan como el mismo", () => {
    const l = createLoginLimiter({ now: clock().now });
    for (let i = 0; i < 5; i++) l.attempt(i % 2 ? " ANA@x.co " : "ana@X.CO", `10.0.0.${i}`);
    expect(l.check("ana@x.co", "9.9.9.9").allowed).toBe(false);
  });

  it("ventana deslizante: se libera cuando el fallo más antiguo sale de la ventana", () => {
    const c = clock();
    const l = createLoginLimiter({ now: c.now });
    l.attempt("a@x.co", "ip"); // t0
    c.advance(5 * MIN);
    for (let i = 0; i < 4; i++) l.attempt("a@x.co", "ip"); // t0+5
    expect(l.check("a@x.co", "ip").allowed).toBe(false);
    c.advance(10 * MIN - 1); // t0+15-1ms: el primero aún cuenta
    expect(l.check("a@x.co", "ip").allowed).toBe(false);
    c.advance(1); // t0+15: sale el primero
    expect(l.check("a@x.co", "ip").allowed).toBe(true);
    l.attempt("a@x.co", "ip");
    expect(l.check("a@x.co", "ip").allowed).toBe(false); // vuelve a haber 5 dentro de la ventana
  });

  it("estando bloqueado, los intentos no alargan el bloqueo", () => {
    const c = clock();
    const l = createLoginLimiter({ now: c.now });
    for (let i = 0; i < 5; i++) l.attempt("a@x.co", "ip");
    for (let i = 0; i < 50; i++) { c.advance(10_000); expect(l.attempt("a@x.co", "ip").allowed).toBe(false); }
    c.advance(15 * MIN - 500_000);
    expect(l.attempt("a@x.co", "ip").allowed).toBe(true);
  });

  it("bloquea la IP a los 20 intentos aunque se rote el correo", () => {
    const l = createLoginLimiter({ now: clock().now });
    for (let i = 0; i < 20; i++) expect(l.attempt(`u${i}@x.co`, "6.6.6.6").allowed).toBe(true);
    expect(l.attempt("nuevo@x.co", "6.6.6.6").allowed).toBe(false);
    expect(l.attempt("nuevo@x.co", "7.7.7.7").allowed).toBe(true); // otra IP sí puede
  });

  it("un login exitoso limpia el contador del correo y devuelve la reserva de la IP", () => {
    const l = createLoginLimiter({ now: clock().now, maxPerIp: 5 });
    for (let i = 0; i < 4; i++) l.attempt("a@x.co", "ip");
    l.attempt("a@x.co", "ip");
    l.success("a@x.co", "ip"); // el 5.º fue correcto
    expect(l.check("a@x.co", "otra").allowed).toBe(true);
    expect(l.check("b@x.co", "ip").allowed).toBe(true); // IP en 4/5
    l.attempt("b@x.co", "ip");
    expect(l.check("c@x.co", "ip").allowed).toBe(false);
  });

  it("mismos parámetros configurables y tope de claves en memoria", () => {
    const l = createLoginLimiter({ now: clock().now, maxKeys: 100 });
    for (let i = 0; i < 1000; i++) l.attempt(`u${i}@x.co`, `ip${i}`);
    expect(l.sizes.email).toBeLessThanOrEqual(100);
    expect(l.sizes.ip).toBeLessThanOrEqual(100);
  });

  it("purga las claves vencidas", () => {
    const c = clock();
    const w = new SlidingWindow(3, MIN, 10, c.now);
    w.hit("k");
    c.advance(MIN);
    expect(w.check("k").allowed).toBe(true);
    expect(w.size).toBe(0);
  });

  it("IP desde cabeceras con valor por defecto", () => {
    const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
    expect(clientIp(h({ "x-forwarded-for": "200.1.2.3, 10.0.0.1" }))).toBe("200.1.2.3");
    expect(clientIp(h({ "x-real-ip": "181.5.5.5" }))).toBe("181.5.5.5");
    expect(clientIp(h({}))).toBe("desconocida");
  });
});
