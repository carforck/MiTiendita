/**
 * Datos de PRUEBA LOCALES: agrega productos reales (nombre, código EAN, precio de referencia y foto)
 * tomados del catálogo público de carulla.com, y busca foto para los productos de demo que no tienen.
 *
 *   npm run db:seed:carulla
 *
 * No borra nada: salta los códigos que ya existen. Las fotos son de terceros: solo para pruebas locales,
 * se guardan en la BD local y en scripts/data/carulla.local/ (ignorados por git). No publicar.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { eq, isNull, sql } from "drizzle-orm";
import { client, db, schema } from "../src/db";
import { saveProductImage } from "../src/server/product-images";

type Item = { category: string; name: string; brand: string; ean: string; price: number; image: string };
const DATA = "scripts/data/carulla.local.json";
const CACHE = "scripts/data/carulla.local";
const UA = "Mozilla/5.0 (X11; Linux x86_64) MiTiendita-dev";
const TAX: Record<string, number> = { Bebidas: 19, "Snacks y dulces": 19, Aseo: 19, "Granos y abarrotes": 5, "Lácteos y huevos": 0, Panadería: 0 };
const STYLE: Record<string, { icon: string; color: string }> = {
  "Granos y abarrotes": { icon: "wheat", color: "amber" }, "Lácteos y huevos": { icon: "milk", color: "blue" }, Bebidas: { icon: "cup-soda", color: "red" },
  "Snacks y dulces": { icon: "cookie", color: "pink" }, Aseo: { icon: "spray-can", color: "teal" }, Panadería: { icon: "croissant", color: "orange" },
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "Arroz DIANA integral (1000  gr)" → "Arroz Diana integral 1 kg" */
function cleanName(raw: string) {
  let s = raw.replace(/\s+/g, " ").replace(/[()]/g, "").trim();
  s = s.replace(/\b([A-ZÁÉÍÓÚÑ]{3,})\b/g, (w) => w[0] + w.slice(1).toLowerCase());
  s = s.replace(/\b(\d+(?:[.,]\d+)?) ?gr?\b/gi, (_, n) => (Number(n) >= 1000 && Number(n) % 1000 === 0 ? `${Number(n) / 1000} kg` : `${n} g`));
  s = s.replace(/\b(\d+(?:[.,]\d+)?) ?ml\b/gi, (_, n) => (Number(n) >= 1000 && Number(n) % 500 === 0 ? `${String(Number(n) / 1000).replace(".", ",")} L` : `${n} ml`));
  return s[0].toUpperCase() + s.slice(1);
}
const round50 = (pesos: number) => Math.max(50, Math.round(pesos / 50) * 50);

async function image(url: string): Promise<Buffer | null> {
  mkdirSync(CACHE, { recursive: true });
  const file = `${CACHE}/${createHash("sha1").update(url).digest("hex").slice(0, 16)}.img`;
  if (existsSync(file)) return readFileSync(file);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA } });
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    writeFileSync(file, b);
    await sleep(150);
    return b;
  } catch { return null; }
}

async function searchImage(name: string): Promise<string | null> {
  const q = encodeURIComponent(name.replace(/\b\d+[.,]?\d*\s?(g|kg|ml|l|x\s?\d+)\b/gi, "").replace(/\s+/g, " ").trim());
  try {
    const r = await fetch(`https://www.carulla.com/io/api/catalog_system/pub/products/search?ft=${q}&_from=0&_to=0`, { headers: { "User-Agent": UA } });
    if (!r.ok) return null;
    const j = (await r.json()) as { items?: { images?: { imageUrl: string }[] }[] }[];
    await sleep(300);
    return j[0]?.items?.[0]?.images?.[0]?.imageUrl ?? null;
  } catch { return null; }
}

async function main() {
  if (!existsSync(DATA)) throw new Error(`Falta ${DATA}. Es un archivo local de prueba (no está en git).`);
  const items = JSON.parse(readFileSync(DATA, "utf8")) as Item[];
  const [admin] = await db.select().from(schema.users).where(eq(schema.users.role, "admin")).limit(1);
  if (!admin) throw new Error("Primero corre npm run db:seed");

  const cats = new Map((await db.select().from(schema.categories)).map((c) => [c.name, c.id]));
  let created = 0, photos = 0, skipped = 0;
  for (const it of items) {
    if (!cats.has(it.category)) {
      const [c] = await db.insert(schema.categories).values({ name: it.category, ...(STYLE[it.category] ?? { icon: "package", color: "gray" }) }).returning();
      cats.set(c.name, c.id);
    }
    const [exists] = await db.select({ id: schema.products.id }).from(schema.products).where(eq(schema.products.code, it.ean));
    if (exists) { skipped++; continue; }
    const price = round50(it.price);
    const n = Number(it.ean.slice(-3));
    const stock = n % 9 === 0 ? 0 : 6 + (n % 45);
    const [p] = await db.transaction(async (tx) => {
      const rows = await tx.insert(schema.products).values({
        code: it.ean, name: cleanName(it.name), icon: null, categoryId: cats.get(it.category)!,
        price: price * 100, cost: round50(price * 0.76) * 100, taxRate: TAX[it.category] ?? 0, minStock: 5, stock,
      }).returning();
      if (stock > 0) await tx.insert(schema.stockMovements).values({ productId: rows[0].id, type: "initial", delta: stock, before: 0, after: stock, reason: "Inventario inicial (datos de prueba)", userId: admin.id });
      return rows;
    });
    created++;
    const img = await image(it.image);
    if (img) { await saveProductImage(null, p.id, img, "carulla.com (prueba)"); photos++; }
    process.stdout.write(".");
  }

  // Productos de demo sin foto: buscar una parecida por nombre
  const bare = await db.select({ id: schema.products.id, name: schema.products.name }).from(schema.products).where(isNull(schema.products.imageAt));
  let found = 0;
  for (const p of bare) {
    const url = await searchImage(p.name);
    const img = url ? await image(url) : null;
    if (img) { await saveProductImage(null, p.id, img, "carulla.com (prueba, por nombre)"); found++; }
    process.stdout.write(img ? "+" : "-");
  }
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(schema.products);
  console.log(`\nCarulla: ${created} productos nuevos (${photos} con foto), ${skipped} ya existían; ${found}/${bare.length} de demo con foto. Total productos: ${total}.`);
}

main().then(() => client.end()).catch(async (e) => { console.error(e); await client.end(); process.exit(1); });
