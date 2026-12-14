import { describe, expect, it } from "vitest";
import {
  changedFields, docBase, docIdError, initials, nitCheckDigit, normalizeDocId, normalizeEmail, normalizeName, normalizePhone,
  searchTerms, validateCustomer,
} from "./customers";

describe("normalización", () => {
  it("nombre: recorta y colapsa espacios", () => {
    expect(normalizeName("  María   Rodríguez ")).toBe("María Rodríguez");
  });
  it.each([
    ["1.020.304.050", "1020304050"], [" 1020 304 050 ", "1020304050"], ["900.123.456-8", "900123456-8"], ["900123456 – 8", "900123456-8"],
    ["", null], ["   ", null], [null, null], [undefined, null],
  ])("documento %s → %s", (s, r) => expect(normalizeDocId(s)).toBe(r));
  it.each([
    ["300 123 4567", "3001234567"], ["(604) 444-1234", "6044441234"], ["+57 300 123 4567", "3001234567"], ["0057 3001234567", "3001234567"],
    ["+1 415 555 0100", "14155550100"], ["", null],
  ])("celular %s → %s", (s, r) => expect(normalizePhone(s)).toBe(r));
  it("email en minúsculas", () => {
    expect(normalizeEmail("  Maria.Rodriguez@Gmail.COM ")).toBe("maria.rodriguez@gmail.com");
    expect(normalizeEmail("")).toBeNull();
  });
});

describe("documento CC/NIT", () => {
  it("dígito de verificación DIAN", () => {
    expect(nitCheckDigit("900123456")).toBe(8);
    expect(nitCheckDigit("890903938")).toBe(8); // Bancolombia
    expect(nitCheckDigit("860034313")).toBe(7); // Davivienda
    expect(nitCheckDigit("800197268")).toBe(4); // DIAN
  });
  it.each(["1020304050", "52345", "900123456", "900123456-8", "890903938-8"])("%s válido", (d) => expect(docIdError(d)).toBeNull());
  it.each([
    ["1234", "entre 5 y 10"], ["12345678901", "entre 5 y 10"], ["CC1020", "solo lleva números"], ["900123456-7", "para 900123456 es 8"],
    ["900123456-", "solo lleva números"], ["900123456-12", "solo lleva números"],
  ])("%s inválido", (d, msg) => expect(docIdError(d)).toContain(msg));
  it("base para unicidad", () => {
    expect(docBase("900123456-8")).toBe("900123456");
    expect(docBase("1020304050")).toBe("1020304050");
  });
});

describe("validateCustomer", () => {
  it("cliente completo, normalizado", () => {
    const r = validateCustomer({ name: " Luz  Dary Gómez ", docId: "43.567.890", phone: "+57 310 555 1234", email: "LuzDary@Hotmail.com" });
    expect(r).toEqual({ ok: true, data: { name: "Luz Dary Gómez", docId: "43567890", phone: "3105551234", email: "luzdary@hotmail.com" } });
  });
  it("solo el nombre es obligatorio", () => {
    expect(validateCustomer({ name: "Don Pedro", docId: "", phone: " ", email: null })).toEqual({
      ok: true, data: { name: "Don Pedro", docId: null, phone: null, email: null },
    });
  });
  it("reúne todos los errores", () => {
    const r = validateCustomer({ name: "A", docId: "12", phone: "12345", email: "no-es-correo" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["docId", "email", "name", "phone"]);
  });
  it("límites del nombre y del celular", () => {
    expect(validateCustomer({ name: "Al" }).ok).toBe(true);
    expect(validateCustomer({ name: "x".repeat(120) }).ok).toBe(true);
    expect(validateCustomer({ name: "x".repeat(121) }).ok).toBe(false);
    expect(validateCustomer({ name: "Ana", phone: "1234567" }).ok).toBe(true);
    expect(validateCustomer({ name: "Ana", phone: "1".repeat(16) }).ok).toBe(false);
  });
  it("correos", () => {
    expect(validateCustomer({ name: "Ana", email: "ana@correo" }).ok).toBe(false);
    expect(validateCustomer({ name: "Ana", email: "ana @correo.com" }).ok).toBe(false);
    expect(validateCustomer({ name: "Ana", email: "ana.perez@correo.com.co" }).ok).toBe(true);
  });
  it("al editar, un documento guardado que no cambia no se revalida", () => {
    expect(validateCustomer({ name: "Restaurante El Fogón", docId: "900123456-7" }, { currentDocId: "900123456-7" }).ok).toBe(true);
    expect(validateCustomer({ name: "Restaurante El Fogón", docId: "900123456-7" }, { currentDocId: null }).ok).toBe(false);
  });
});

describe("utilidades", () => {
  it("campos cambiados", () => {
    const a = { name: "Ana", docId: null, phone: "3001234567", email: null };
    expect(changedFields(a, { ...a, phone: "3007654321", email: "ana@x.co" })).toEqual(["phone", "email"]);
    expect(changedFields(a, { ...a })).toEqual([]);
  });
  it.each([["María Rodríguez", "MR"], ["restaurante el fogón", "RE"], ["Ñoño", "Ñ"], ["  ", "?"], ["Tienda 2 Hermanos", "T2"]])("iniciales %s → %s", (n, i) =>
    expect(initials(n)).toBe(i));
  it("términos de búsqueda", () => {
    expect(searchTerms("  maría ")).toEqual({ text: "maría", digits: "" });
    expect(searchTerms("300 123")).toEqual({ text: "300 123", digits: "300123" });
    expect(searchTerms("1.020.304")).toEqual({ text: "1.020.304", digits: "1020304" });
    expect(searchTerms("")).toBeNull();
  });
});
