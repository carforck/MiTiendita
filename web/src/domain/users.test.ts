import { describe, expect, it } from "vitest";
import {
  avatarColor, checkUserChange, initials, invalidatesSessions, isRole, PERMISSION_LABEL, permissionMatrix,
  validateEmail, validateName, validatePassword,
} from "./users";
import { PERMISSIONS } from "./permissions";

describe("validaciones de usuario", () => {
  it("nombre 2–120, recorta y colapsa espacios", () => {
    expect(validateName("  María   José  ")).toEqual({ ok: true, value: "María José" });
    expect(validateName("A").ok).toBe(false);
    expect(validateName("   ").ok).toBe(false);
    expect(validateName("x".repeat(120)).ok).toBe(true);
    expect(validateName("x".repeat(121)).ok).toBe(false);
  });
  it("correo válido y normalizado a minúsculas", () => {
    expect(validateEmail("  Laura.Gomez@Tienda.CO ")).toEqual({ ok: true, value: "laura.gomez@tienda.co" });
    for (const bad of ["", "laura", "laura@", "@tienda.co", "laura@tienda", "la ura@tienda.co"]) expect(validateEmail(bad).ok).toBe(false);
  });
  it("contraseña ≥ 8 y ≤ 72 bytes", () => {
    expect(validatePassword("1234567").ok).toBe(false);
    expect(validatePassword("12345678").ok).toBe(true);
    expect(validatePassword("        ").ok).toBe(false);
    expect(validatePassword("ñ".repeat(37)).ok).toBe(false); // 74 bytes
  });
  it("rol", () => {
    expect(isRole("cajero")).toBe(true);
    expect(isRole("root")).toBe(false);
  });
});

describe("regla del último administrador activo", () => {
  const admin = { id: 1, role: "admin" as const, active: true };
  it("no puedes desactivarte ni quitarte el rol admin", () => {
    expect(checkUserChange(1, admin, { role: "admin", active: false }, 3)).toBe("self_deactivate");
    expect(checkUserChange(1, admin, { role: "cajero", active: true }, 3)).toBe("self_demote");
    expect(checkUserChange(1, admin, { role: "admin", active: true }, 1)).toBeNull();
  });
  it("no puede quedar 0 administradores activos", () => {
    expect(checkUserChange(9, admin, { role: "cajero", active: true }, 1)).toBe("last_admin");
    expect(checkUserChange(9, admin, { role: "admin", active: false }, 1)).toBe("last_admin");
    expect(checkUserChange(9, admin, { role: "cajero", active: true }, 2)).toBeNull();
  });
  it("cambios a usuarios no admin o admins inactivos no cuentan", () => {
    expect(checkUserChange(9, { id: 2, role: "cajero", active: true }, { role: "cajero", active: false }, 1)).toBeNull();
    expect(checkUserChange(9, { id: 3, role: "admin", active: false }, { role: "cajero", active: false }, 1)).toBeNull();
    expect(checkUserChange(9, { id: 2, role: "cajero", active: true }, { role: "admin", active: true }, 1)).toBeNull();
  });
});

describe("sesiones e info de roles", () => {
  const u = { id: 2, role: "cajero" as const, active: true, email: "a@x.co" };
  it("invalida sesiones al desactivar, cambiar rol o correo", () => {
    expect(invalidatesSessions(u, { role: "cajero", active: true, email: "a@x.co" })).toBe(false);
    expect(invalidatesSessions(u, { role: "cajero", active: false, email: "a@x.co" })).toBe(true);
    expect(invalidatesSessions(u, { role: "comprador", active: true, email: "a@x.co" })).toBe(true);
    expect(invalidatesSessions(u, { role: "cajero", active: true, email: "b@x.co" })).toBe(true);
  });
  it("todos los permisos tienen descripción y la matriz cubre todo", () => {
    for (const p of PERMISSIONS) expect(PERMISSION_LABEL[p]).toBeTruthy();
    for (const r of permissionMatrix()) expect(r.granted.length + r.denied.length).toBe(PERMISSIONS.length);
    expect(permissionMatrix().find((r) => r.role === "admin")!.denied).toEqual([]);
  });
  it("iniciales y color estable", () => {
    expect(initials("Laura Gómez Pérez")).toBe("LP");
    expect(initials("ana")).toBe("A");
    expect(avatarColor(5)).toBe(avatarColor(5));
  });
});
