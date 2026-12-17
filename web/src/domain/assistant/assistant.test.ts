import { describe, expect, it } from "vitest";
import { normalize, readAmount, readNumber, words } from "./text";
import { pickBest, pickPerson, type CatalogItem } from "./match";
import { BIG_QTY, guessExpenseCategory, interpret, parseClause, parseCommand, parseQuery, splitClauses, type Step } from "./interpret";
import { validateAliases } from "./aliases";

const P = (id: number, name: string, price = 1000_00, aliases: string[] = []): CatalogItem => ({ id, name, price, stock: 50, aliases });
const catalog: CatalogItem[] = [
  P(1, "Leche Alquería 1,1 L", 5_200_00),
  P(2, "Leche Alqueria deslactosada caja 4 L", 18_900_00),
  P(3, "Leche Alqueria deslactosada caja 1 L", 5_900_00),
  P(4, "Pan tajado Bimbo", 6_500_00),
  P(5, "Pan Tajado Bimbo dorado 460 g", 7_200_00),
  P(6, "Pan Tajado Bimbo mantequilla 600 g", 8_100_00),
  P(7, "Harina Pan maíz blanco 1 kg", 4_300_00),
  P(8, "Pandebono", 1_500_00),
  P(9, "Panela La Pradera 500 g", 3_200_00),
  P(10, "Cerveza Águila lata", 3_000_00),
  P(11, "Huevos AA x 30", 18_000_00),
  P(12, "Café Sello Rojo 250 g", 9_800_00),
  P(13, "Café Sello Rojo molido 110 g", 4_900_00),
  P(14, "Coca-Cola 1,5 L", 6_000_00),
  P(15, "Arroz Diana blanco vitamor 3 kg", 14_500_00),
  P(16, "Papas Margarita naturales 300 g", 9_900_00),
];
const withAlias = catalog.map((p) => (p.id === 4 ? { ...p, aliases: ["pan", "pan bimbo"] } : p.id === 10 ? { ...p, aliases: ["pola"] } : p));
const customers = [{ id: 1, name: "Luz Dary Gómez" }, { id: 2, name: "María Rodríguez" }, { id: 3, name: "Pedro Pérez" }, { id: 4, name: "Pedro Gómez" }];
const ctx = { products: catalog, customers };

const adds = (steps: Step[]) => steps.filter((s) => s.kind === "add").map((s) => s.kind === "add" && [s.productId, s.qty]);

describe("texto y números", () => {
  it("normaliza tildes, signos y puntos de miles", () => {
    expect(normalize("¿Cuánto VENDÍ hoy?")).toBe("cuanto vendi hoy");
    expect(normalize("Cóbrale con 20.000")).toBe("cobrale con 20000");
    expect(normalize("1.500.000")).toBe("1500000");
    expect(normalize("Leche 1,1 L")).toBe("leche 1,1 l");
    expect(words("Arroz 500g x3")).toEqual(["arroz", "500", "g", "x", "3"]);
  });
  it("lee números en palabras", () => {
    const n = (s: string) => readNumber(words(s))?.value;
    expect(n("dos")).toBe(2);
    expect(n("una")).toBe(1);
    expect(n("doce")).toBe(12);
    expect(n("treinta y cinco")).toBe(35);
    expect(n("ciento veinte")).toBe(120);
    expect(n("dos mil quinientos")).toBe(2500);
    expect(n("veinte mil")).toBe(20000);
    expect(n("20 mil")).toBe(20000);
    expect(n("2 mil 500")).toBe(2500);
    expect(n("mil")).toBe(1000);
    expect(n("un millon")).toBe(1_000_000);
    expect(n("pan")).toBeUndefined();
    expect(readNumber(words("dos tres"))?.used).toBe(1);
  });
  it("lee montos en pesos y los devuelve en centavos", () => {
    expect(readAmount("20 mil")).toBe(20_000_00);
    expect(readAmount("20.000")).toBe(20_000_00);
    expect(readAmount("$ 20000")).toBe(20_000_00);
    expect(readAmount("veinte mil")).toBe(20_000_00);
    expect(readAmount("cincuenta mil pesos")).toBe(50_000_00);
    expect(readAmount("20 lucas")).toBe(20_000_00);
    expect(readAmount("20k")).toBe(20_000_00);
    expect(readAmount("mil")).toBe(1_000_00);
    expect(readAmount("dos mil quinientos")).toBe(2_500_00);
    expect(readAmount("un gasto de 15 mil")).toBe(15_000_00);
    expect(readAmount("nada")).toBeNull();
  });
  it("en el cobro, 'con 20' son 20 mil", () => {
    expect(readAmount("con 20", { bareThousands: true })).toBe(20_000_00);
    expect(readAmount("con 50", { bareThousands: true })).toBe(50_000_00);
    expect(readAmount("con 5000", { bareThousands: true })).toBe(5_000_00);
    expect(readAmount("con 500", { bareThousands: true })).toBe(500_00);
  });
});

describe("búsqueda de productos", () => {
  it("encuentra por nombre con plural, tildes y prefijos", () => {
    expect(pickBest("leches alqueria", catalog)).toMatchObject({ kind: "one", item: { id: 1 } });
    expect(pickBest("leche alq", catalog)).toMatchObject({ kind: "one", item: { id: 1 } });
    expect(pickBest("pandebonos", catalog)).toMatchObject({ kind: "one", item: { id: 8 } });
    expect(pickBest("huevo", catalog)).toMatchObject({ kind: "one", item: { id: 11 } });
    expect(pickBest("coca cola", catalog)).toMatchObject({ kind: "one", item: { id: 14 } });
    expect(pickBest("cocacola", catalog)).toMatchObject({ kind: "one", item: { id: 14 } });
  });
  it("tolera un error de tipeo", () => {
    expect(pickBest("lehce alqueria", catalog)).toMatchObject({ kind: "one", item: { id: 1 } });
    expect(pickBest("margarita", catalog)).toMatchObject({ kind: "one", item: { id: 16 } });
    expect(pickBest("cervesa", catalog)).toMatchObject({ kind: "one", item: { id: 10 } });
  });
  it("prefiere el nombre más corto cuando el resto es tamaño o variante", () => {
    expect(pickBest("pan tajado", catalog)).toMatchObject({ kind: "one", item: { id: 4 } });
    expect(pickBest("cafe sello rojo", catalog)).toMatchObject({ kind: "one", item: { id: 12 } });
    expect(pickBest("leche deslactosada 4 l", catalog)).toMatchObject({ kind: "one", item: { id: 2 } });
  });
  it("si hay varios igual de buenos, ofrece opciones", () => {
    const r = pickBest("pan", catalog);
    expect(r.kind).toBe("many");
    if (r.kind === "many") {
      expect(r.options.map((o) => o.id)).toEqual(expect.arrayContaining([4, 5, 6, 7]));
      expect(r.options.map((o) => o.id)).not.toContain(9); // panela no es pan
    }
    expect(pickBest("leche deslactosada", catalog).kind).toBe("many");
  });
  it("el alias gana: 'pan' → Pan tajado Bimbo, 'pola' → Águila", () => {
    expect(pickBest("pan", withAlias)).toMatchObject({ kind: "one", item: { id: 4 } });
    expect(pickBest("panes", withAlias)).toMatchObject({ kind: "one", item: { id: 4 } });
    expect(pickBest("polas", withAlias)).toMatchObject({ kind: "one", item: { id: 10 } });
    expect(pickBest("pan bimbo", withAlias)).toMatchObject({ kind: "one", item: { id: 4 } });
  });
  it("nada parecido → none", () => {
    expect(pickBest("televisor", catalog).kind).toBe("none");
    expect(pickBest("", catalog).kind).toBe("none");
  });
  it("clientes por nombre parcial y con tratamiento", () => {
    expect(pickPerson("Luz Dary", customers)).toMatchObject({ kind: "one", item: { id: 1 } });
    expect(pickPerson("doña luz", customers)).toMatchObject({ kind: "one", item: { id: 1 } });
    expect(pickPerson("la señora María", customers)).toMatchObject({ kind: "one", item: { id: 2 } });
    expect(pickPerson("pedro", customers).kind).toBe("many");
    expect(pickPerson("don pedro perez", customers)).toMatchObject({ kind: "one", item: { id: 3 } });
    expect(pickPerson("Jacinto", customers).kind).toBe("none");
  });
});

describe("frases", () => {
  it("parte en frases por 'y', comas y 'luego'", () => {
    expect(splitClauses("dos leches alquería y un pan tajado")).toEqual(["dos leches alqueria", "un pan tajado"]);
    expect(splitClauses("3 pan, 2 huevos y cóbrale con 20 mil")).toEqual(["3 pan", "2 huevos", "cobrale con 20 mil"]);
    expect(splitClauses("una leche 1,1 l")).toEqual(["una leche 1,1 l"]);
    expect(splitClauses("sal y pimienta")).toEqual(["sal y pimienta"]);
    expect(splitClauses("2 panes a nombre de Luz Dary")).toEqual(["2 panes", "a nombre de luz dary"]);
  });
  it("cantidades al inicio, en palabras o al final", () => {
    expect(parseClause("3 pan")).toEqual({ kind: "add", qty: 3, query: "pan", explicitQty: true });
    expect(parseClause("tres panes")).toMatchObject({ qty: 3, query: "panes" });
    expect(parseClause("un pan tajado")).toMatchObject({ qty: 1, query: "pan tajado", explicitQty: false });
    expect(parseClause("pan x3")).toMatchObject({ qty: 3, query: "pan" });
    expect(parseClause("3x pan")).toMatchObject({ qty: 3, query: "pan" });
    expect(parseClause("media docena de huevos")).toMatchObject({ qty: 6, query: "huevos" });
    expect(parseClause("un par de polas")).toMatchObject({ qty: 2, query: "polas" });
    expect(parseClause("dame dos leches")).toMatchObject({ qty: 2, query: "leches" });
    expect(parseClause("agrégale una coca cola")).toMatchObject({ qty: 1, query: "coca cola" });
    expect(parseClause("pandebono")).toMatchObject({ qty: 1, query: "pandebono" });
  });
  it("quitar, vaciar, cobrar y cliente", () => {
    expect(parseClause("quita el pan")).toEqual({ kind: "remove", qty: null, query: "pan" });
    expect(parseClause("sácale un pan")).toEqual({ kind: "remove", qty: 1, query: "pan" });
    expect(parseClause("quita todo")).toEqual({ kind: "clear" });
    expect(parseClause("vacía")).toEqual({ kind: "clear" });
    expect(parseClause("vaciar el carrito")).toEqual({ kind: "clear" });
    expect(parseClause("cancela la venta")).toEqual({ kind: "clear" });
    expect(parseClause("cóbrale con 20 mil")).toEqual({ kind: "pay", cash: 20_000_00 });
    expect(parseClause("cobra con veinte mil")).toEqual({ kind: "pay", cash: 20_000_00 });
    expect(parseClause("me paga con 50")).toEqual({ kind: "pay", cash: 50_000_00 });
    expect(parseClause("con 10 mil")).toEqual({ kind: "pay", cash: 10_000_00 });
    expect(parseClause("cobra exacto")).toEqual({ kind: "pay", cash: "exact" });
    expect(parseClause("paga justo")).toEqual({ kind: "pay", cash: "exact" });
    expect(parseClause("cobrar")).toEqual({ kind: "pay", cash: null });
    expect(parseClause("a nombre de Luz Dary")).toEqual({ kind: "customer", name: "luz dary", credit: false });
    expect(parseClause("cliente María")).toMatchObject({ kind: "customer", name: "maria" });
    expect(parseClause("fíale a doña Luz")).toMatchObject({ kind: "customer", credit: true });
  });
  it("gastos con monto, descripción y categoría", () => {
    expect(parseClause("registra un gasto de 15 mil en bolsas")).toEqual({ kind: "expense", amount: 15_000_00, description: "Bolsas", category: "insumos" });
    expect(parseClause("gasté 80 mil de luz")).toMatchObject({ amount: 80_000_00, category: "servicios" });
    expect(parseClause("pagué 12.000 de domicilio")).toMatchObject({ amount: 12_000_00, category: "transporte" });
    expect(guessExpenseCategory("arriendo de diciembre")).toBe("arriendo");
    expect(guessExpenseCategory("algo raro")).toBe("otro");
  });
  it("las preguntas van completas al servidor", () => {
    expect(parseCommand("¿cuánto vendí hoy y ayer?")).toEqual([{ kind: "question" }]);
    expect(parseCommand("cuanto me debe pedro")).toEqual([{ kind: "question" }]);
    expect(parseCommand("qué se está agotando")).toEqual([{ kind: "question" }]);
  });
});

describe("pasos sobre la tienda", () => {
  it("varios productos de una vez", () => {
    expect(adds(interpret("dos leches alquería y un pan tajado", ctx))).toEqual([[1, 2], [4, 1]]);
    expect(adds(interpret("3 pandebonos, 1 coca cola", ctx))).toEqual([[8, 3], [14, 1]]);
  });
  it("ambigüedad → opciones con precio", () => {
    const [s] = interpret("3 pan", ctx);
    expect(s.kind).toBe("choose");
    if (s.kind === "choose") { expect(s.qty).toBe(3); expect(s.options[0]).toHaveProperty("price"); }
    expect(interpret("3 pan", { ...ctx, products: withAlias })[0]).toMatchObject({ kind: "add", productId: 4, qty: 3 });
  });
  it("cantidades grandes piden confirmación", () => {
    expect(interpret(`${BIG_QTY + 30} pandebonos`, ctx)[0]).toMatchObject({ kind: "confirm_add", qty: BIG_QTY + 30 });
    expect(interpret(`${BIG_QTY} pandebonos`, ctx)[0]).toMatchObject({ kind: "add" });
  });
  it("quitar busca solo en el carrito", () => {
    const cart = [{ productId: 5, quantity: 2 }, { productId: 8, quantity: 1 }];
    expect(interpret("quita el pan", { ...ctx, cart })).toEqual([{ kind: "remove", productId: 5, name: "Pan Tajado Bimbo dorado 460 g", qty: null }]);
    expect(interpret("quita la coca cola", { ...ctx, cart })).toEqual([{ kind: "remove_missing", query: "coca cola" }]);
  });
  it("pedido completo con cobro y cliente", () => {
    const s = interpret("2 huevos y una coca cola a nombre de Luz Dary, cóbrale con 50 mil", ctx);
    expect(s.map((x) => x.kind)).toEqual(["add", "add", "customer", "pay"]);
    expect(s[3]).toEqual({ kind: "pay", cash: 50_000_00 });
  });
  it("cliente ambiguo o desconocido", () => {
    expect(interpret("a nombre de pedro", ctx)[0]).toMatchObject({ kind: "choose_customer" });
    expect(interpret("a nombre de jacinto", ctx)[0]).toMatchObject({ kind: "customer_missing" });
  });
  it("lo que no se reconoce va a la IA; un producto que no existe se avisa", () => {
    expect(interpret("organiza mi bodega", ctx)).toEqual([{ kind: "ask" }]);
    expect(interpret("cuánto vendí hoy", ctx)).toEqual([{ kind: "ask" }]);
    expect(interpret("2 televisores", ctx)).toEqual([{ kind: "not_found", query: "televisores" }]);
    expect(interpret("2 pandebonos y un televisor", ctx).map((x) => x.kind)).toEqual(["add", "not_found"]);
  });
});

describe("consultas sin IA", () => {
  it("ventas por período", () => {
    expect(parseQuery("¿cuánto vendí hoy?")).toEqual({ tool: "ventas", range: "hoy" });
    expect(parseQuery("cuanto vendimos esta semana")).toEqual({ tool: "ventas", range: "7d" });
    expect(parseQuery("ventas del mes")).toEqual({ tool: "ventas", range: "mes" });
    expect(parseQuery("cuánto vendí ayer")).toBeNull();
  });
  it("agotados y fiado", () => {
    expect(parseQuery("qué se está agotando")).toEqual({ tool: "stock_bajo" });
    expect(parseQuery("que hay que pedir")).toEqual({ tool: "stock_bajo" });
    expect(parseQuery("¿cuánto me debe Pedro?")).toEqual({ tool: "fiado", name: "pedro" });
    expect(parseQuery("quién me debe")).toEqual({ tool: "fiado", name: null });
    expect(parseQuery("organiza la bodega")).toBeNull();
  });
});

describe("alias de producto", () => {
  it("limpia, quita repetidos y limita", () => {
    expect(validateAliases(["  Pan ", "pan", "Pola", ""])).toEqual({ ok: true, value: ["pan", "pola"] });
    expect(validateAliases(["p"]).ok).toBe(false);
    expect(validateAliases(Array.from({ length: 13 }, (_, i) => `alias ${i}`)).ok).toBe(false);
    expect(validateAliases(["x".repeat(41)]).ok).toBe(false);
  });
});
