import { describe, expect, it } from "vitest";
import {
  changedPriceFields, cleanCode, codeIncludes, codeKeys, diff, marginPct, matchesQuery, nameKey, normalizeCode, sameCode, stockLevel, taxIncluded, validateCategory, validateInitialStock,
  validateProduct, type ProductInput,
} from "./products";

const base = (o: Partial<ProductInput> = {}): ProductInput => ({
  code: "7702001", name: "Leche Alquería 1,1 L", categoryId: 2, icon: null, price: 5_200_00, cost: 4_300_00, taxRate: 0, minStock: 12, active: true, ...o,
});
const icons = new Set(["milk", "package"]);
const isIcon = (n: string) => icons.has(n);

describe("validateProduct", () => {
  it("acepta un producto válido y normaliza código y nombre", () => {
    const r = validateProduct(base({ code: "  ab-12.x ", name: "  Leche   entera " }), isIcon);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.code).toBe("AB-12.X");
      expect(r.value.name).toBe("Leche entera");
      expect(r.warnings).toEqual([]);
    }
  });

  it.each([
    ["", "code"], ["7/701", "code"], ["-77", "code"], ["X".repeat(41), "code"], ["ñandú", "code"],
  ])("código %j inválido", (code, field) => {
    const r = validateProduct(base({ code }), isIcon);
    expect(r.ok === false && field in r.errors).toBe(true);
  });

  it("nombre de 2 a 120 caracteres", () => {
    expect(validateProduct(base({ name: " a " })).ok).toBe(false);
    expect(validateProduct(base({ name: "x".repeat(121) })).ok).toBe(false);
    expect(validateProduct(base({ name: "Té" })).ok).toBe(true);
  });

  it("precio y costo ≥ 0, enteros en céntimos y con tope", () => {
    for (const price of [-1, 1.5, null, 100_000_000_00]) {
      const r = validateProduct(base({ price }));
      expect(r.ok === false && "price" in r.errors).toBe(true);
    }
    const c = validateProduct(base({ cost: -100 }));
    expect(c.ok === false && "cost" in c.errors).toBe(true);
    expect(validateProduct(base({ cost: 0 })).ok).toBe(true);
  });

  it.each([0, 5, 19])("IVA %i %% permitido", (taxRate) => expect(validateProduct(base({ taxRate })).ok).toBe(true));
  it.each([16, 8, -5, 19.5])("IVA %d no permitido", (taxRate) => {
    const r = validateProduct(base({ taxRate }));
    expect(r.ok === false && "taxRate" in r.errors).toBe(true);
  });

  it("stock mínimo entero ≥ 0", () => {
    expect(validateProduct(base({ minStock: -1 })).ok).toBe(false);
    expect(validateProduct(base({ minStock: 2.5 })).ok).toBe(false);
    expect(validateProduct(base({ minStock: 0 })).ok).toBe(true);
  });

  it("categoría obligatoria e ícono del catálogo o null", () => {
    expect(validateProduct(base({ categoryId: 0 }), isIcon).ok).toBe(false);
    expect(validateProduct(base({ icon: "milk" }), isIcon).ok).toBe(true);
    const r = validateProduct(base({ icon: "soap" }), isIcon);
    expect(r.ok === false && "icon" in r.errors).toBe(true);
  });

  it("advierte (sin bloquear) si el precio queda por debajo del costo", () => {
    const r = validateProduct(base({ price: 4_000_00, cost: 4_300_00 }));
    expect(r.ok && r.warnings.length).toBe(1);
  });

  it("un producto activo necesita precio > 0; inactivo puede quedar en 0", () => {
    const r = validateProduct(base({ price: 0 }));
    expect(r.ok === false && "active" in r.errors).toBe(true);
    expect(validateProduct(base({ price: 0, cost: 0, active: false })).ok).toBe(true);
  });
});

describe("stock inicial y nivel de stock", () => {
  it.each([[0, null], [24, null]])("%i válido", (n, e) => expect(validateInitialStock(n)).toBe(e));
  it.each([-1, 1.5, 2_000_000])("%d inválido", (n) => expect(validateInitialStock(n)).not.toBeNull());
  it("agotado, bajo y normal", () => {
    expect(stockLevel(0, 5)).toBe("out");
    expect(stockLevel(5, 5)).toBe("low");
    expect(stockLevel(6, 5)).toBe("ok");
  });
});

describe("margen e IVA", () => {
  it("margen sobre el precio con IVA incluido", () => {
    expect(marginPct(6_500_00, 5_000_00)).toBe(23.1);
    expect(marginPct(1_000_00, 1_200_00)).toBe(-20);
    expect(marginPct(0, 100)).toBeNull();
  });
  it("IVA contenido en el precio", () => {
    expect(taxIncluded(11_900_00, 19)).toBe(1_900_00);
    expect(taxIncluded(10_500_00, 5)).toBe(500_00);
    expect(taxIncluded(5_000_00, 0)).toBe(0);
  });
});

describe("cambios para auditoría", () => {
  it("detecta qué campos de precio cambiaron", () => {
    expect(changedPriceFields({ price: 1, cost: 1, taxRate: 0 }, { price: 2, cost: 1, taxRate: 19 })).toEqual(["price", "taxRate"]);
    expect(changedPriceFields({ price: 1, cost: 1, taxRate: 0 }, { price: 1, cost: 1, taxRate: 0 })).toEqual([]);
  });
  it("diff devuelve antes y después solo de lo cambiado", () => {
    const d = diff({ name: "A", minStock: 1, active: true }, { name: "B", minStock: 1, active: false }, ["name", "minStock", "active"]);
    expect(d.changed).toEqual(["name", "active"]);
    expect(d.before).toEqual({ name: "A", active: true });
    expect(d.after).toEqual({ name: "B", active: false });
  });
});

describe("categorías y búsqueda", () => {
  const isColor = (c: string) => ["blue", "green"].includes(c);
  it("valida nombre, ícono y color de la paleta", () => {
    expect(validateCategory({ name: " Frutas  y verduras ", icon: "milk", color: "green" }, isIcon, isColor)).toMatchObject({ ok: true, value: { name: "Frutas y verduras" } });
    const r = validateCategory({ name: "F", icon: "x", color: "fucsia" }, isIcon, isColor);
    expect(r.ok === false && Object.keys(r.errors).sort()).toEqual(["color", "icon", "name"]);
  });
  it("nombres iguales sin tildes ni mayúsculas", () => expect(nameKey(" Lácteos  ")).toBe(nameKey("LACTEOS")));
  it("busca por nombre sin tildes o por código", () => {
    const p = { name: "Azúcar Manuelita 1 kg", code: "7701004" };
    expect(matchesQuery(p, "azucar")).toBe(true);
    expect(matchesQuery(p, "1004")).toBe(true);
    expect(matchesQuery(p, "panela")).toBe(false);
    expect(matchesQuery(p, "  ")).toBe(true);
  });
  it("normaliza el código a mayúsculas", () => expect(normalizeCode(" abc ")).toBe("ABC"));
  it("normaliza quitando espacios y separadores visuales", () => {
    expect(normalizeCode("7702 001 040 107")).toBe("7702001040107");
    expect(normalizeCode("7702-0010-40107")).toBe("7702001040107");
    expect(normalizeCode(" qr-prueba-001 ")).toBe("QRPRUEBA001");
    expect(normalizeCode("ABC.123")).toBe("ABC123");
    expect(normalizeCode("77/02_00:1\t")).toBe("7702001");
    expect(normalizeCode("ñ-é ")).toBe("");
  });
  it("mismo código aunque venga con espacios, guiones o puntos", () => {
    expect(sameCode("7702001040107", "7702 001 040 107")).toBe(true);
    expect(sameCode("7702001040107", "7702-0010-40107")).toBe(true);
    expect(sameCode("QR-PRUEBA-001", " qr-prueba-001 ")).toBe(true);
    expect(sameCode("QRPRUEBA001", "QR-PRUEBA-001")).toBe(true);
    expect(sameCode("ABC123", "ABC.123")).toBe(true);
    expect(sameCode("7702 001 040 107", "7702001040108")).toBe(false);
    expect(sameCode("", " - ")).toBe(false); // vacío nunca coincide
  });
  it("claves para buscar en la base (UPC-A = EAN-13 con 0)", () => {
    expect(codeKeys("7702-0010-40107")).toEqual(["7702001040107"]);
    expect(codeKeys("012345 678905")).toEqual(["012345678905", "0012345678905"]);
    expect(codeKeys("0012345678905")).toEqual(["0012345678905", "012345678905"]);
    expect(codeKeys(" -. ")).toEqual([]);
  });
  it("guarda el código recortado, en mayúsculas y sin espacios", () => {
    expect(cleanCode(" qr-prueba-001 ")).toBe("QR-PRUEBA-001");
    expect(cleanCode("7702 001 040 107")).toBe("7702001040107");
    // Los espacios ya no invalidan: se quitan al guardar
    const r = validateProduct(base({ code: " 7702 001 040 107 " }), isIcon);
    expect(r.ok && r.value.code).toBe("7702001040107");
  });
  it("búsqueda parcial por código normalizada", () => {
    expect(codeIncludes("7702001040107", "7702-001")).toBe(true);
    expect(codeIncludes("QR-PRUEBA-001", "prueba 001")).toBe(true);
    expect(codeIncludes("7702001040107", "")).toBe(false);
  });
  it("compara códigos leídos por cámara (mayúsculas, UPC-A = EAN-13 con 0)", () => {
    expect(sameCode("ABC-1", " abc-1 ")).toBe(true);
    expect(sameCode("0012345678905", "012345678905")).toBe(true);
    expect(sameCode("7701001", "77010010")).toBe(false);
  });
});
