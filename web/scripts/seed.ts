/* Datos de desarrollo. Ejecutar: npm run db:seed (borra y recrea todo). */
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { TRANSFER_CHANNELS } from "../src/domain/payments";

const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client, { schema });

async function main() {
  await db.execute(sql`truncate audit_log, stock_movements, cash_moves, sale_return_items, sale_returns, sale_payments, sale_lines, sales,
    cash_sessions, purchase_lines, purchases, suppliers, products, categories, payment_methods, customers, sessions, users restart identity cascade`);

  const hash = (p: string) => bcrypt.hashSync(p, 10);
  const [admin] = await db.insert(schema.users).values([
    { name: "Ana Administradora", email: "admin@mitiendita.local", passwordHash: hash("admin123"), role: "admin" },
    { name: "Carlos Cajero", email: "cajero@mitiendita.local", passwordHash: hash("cajero123"), role: "cajero" },
    { name: "Bea Compradora", email: "compras@mitiendita.local", passwordHash: hash("compras123"), role: "comprador" },
  ]).returning();

  await db.insert(schema.paymentMethods).values([
    { name: "Efectivo", kind: "cash", icon: "banknote" },
    { name: "Datáfono", kind: "other", icon: "credit-card", asksReference: true },
    { name: "Transferencia", kind: "other", icon: "landmark", channels: TRANSFER_CHANNELS, asksReference: true },
  ]);

  const cats = await db.insert(schema.categories).values([
    { name: "Granos y abarrotes", icon: "wheat", color: "amber" },
    { name: "Lácteos y huevos", icon: "milk", color: "blue" },
    { name: "Bebidas", icon: "cup-soda", color: "red" },
    { name: "Snacks y dulces", icon: "cookie", color: "pink" },
    { name: "Aseo", icon: "spray-can", color: "teal" },
    { name: "Panadería", icon: "croissant", color: "orange" },
  ]).returning();
  const c = Object.fromEntries(cats.map((x) => [x.name.split(" ")[0], x.id]));

  // [código, nombre, categoría, precio, costo, iva, stock, mínimo]
  const rows: [string, string, string, number, number, number, number, number, string][] = [
    ["7701001", "Arroz Diana 500 g", "Granos", 2900, 2300, 0, 60, 15, "wheat"],
    ["7701002", "Frijol cargamanto 500 g", "Granos", 6800, 5200, 0, 25, 8, "bean"],
    ["7701003", "Aceite Premier 1 L", "Granos", 12900, 10400, 19, 18, 6, "droplet"],
    ["7701004", "Azúcar Manuelita 1 kg", "Granos", 4800, 3900, 5, 40, 10, "candy"],
    ["7701005", "Sal Refisal 1 kg", "Granos", 2400, 1700, 0, 30, 6, "salad"],
    ["7701006", "Pasta Doria spaghetti 250 g", "Granos", 2600, 1900, 5, 45, 10, "soup"],
    ["7701007", "Café Sello Rojo 250 g", "Granos", 11500, 9100, 5, 4, 6, "coffee"],
    ["7702001", "Leche Alquería 1,1 L", "Lácteos", 5200, 4300, 0, 36, 12, "milk"],
    ["7702002", "Huevos AA x 30", "Lácteos", 18900, 15600, 0, 12, 4, "egg"],
    ["7702003", "Queso campesino 250 g", "Lácteos", 7800, 6000, 0, 10, 4, "cheese"],
    ["7702004", "Yogurt Alpina 200 g", "Lácteos", 3200, 2400, 19, 24, 8, "ice-cream-cone"],
    ["7703001", "Coca-Cola 1,5 L", "Bebidas", 6500, 5000, 19, 30, 10, "cup-soda"],
    ["7703002", "Agua Cristal 600 ml", "Bebidas", 2000, 1300, 19, 48, 12, "glass-water"],
    ["7703003", "Jugo Hit mora 500 ml", "Bebidas", 3000, 2200, 19, 2, 8, "citrus"],
    ["7703004", "Cerveza Águila lata", "Bebidas", 3500, 2700, 19, 72, 24, "beer"],
    ["7704001", "Papas Margarita 105 g", "Snacks", 5200, 3900, 19, 20, 6, "popcorn"],
    ["7704002", "Chocolatina Jet", "Snacks", 1500, 1000, 19, 80, 20, "candy"],
    ["7704003", "Galletas Festival", "Snacks", 1200, 800, 19, 50, 15, "cookie"],
    ["7705001", "Jabón Rey barra", "Aseo", 3400, 2600, 19, 22, 6, "sparkles"],
    ["7705002", "Papel higiénico Familia x4", "Aseo", 9800, 7900, 19, 15, 5, "scroll"],
    ["7705003", "Detergente Fab 500 g", "Aseo", 7200, 5600, 19, 0, 5, "washing-machine"],
    ["7706001", "Pan tajado Bimbo", "Panadería", 7900, 6200, 0, 14, 5, "sandwich"],
    ["7706002", "Almojábana", "Panadería", 1800, 900, 0, 30, 10, "donut"],
    ["7706003", "Pandebono", "Panadería", 1800, 900, 0, 30, 10, "croissant"],
  ];
  const prods = await db.insert(schema.products).values(
    rows.map(([code, name, cat, price, cost, taxRate, , minStock, icon]) => ({
      code, name, icon, categoryId: c[cat], price: price * 100, cost: cost * 100, taxRate, minStock, stock: 0,
    })),
  ).returning();
  // El stock inicial entra como movimiento de kardex, como cualquier otro cambio
  for (const [i, p] of prods.entries()) {
    const qty = rows[i][6];
    if (qty === 0) continue;
    await db.update(schema.products).set({ stock: qty }).where(sql`id = ${p.id}`);
    await db.insert(schema.stockMovements).values({ productId: p.id, type: "initial", delta: qty, before: 0, after: qty, reason: "Inventario inicial", userId: admin.id });
  }

  await db.insert(schema.customers).values([
    { name: "María Rodríguez", docId: "1020304050", phone: "3001234567" },
    { name: "Restaurante El Fogón", docId: "900123456-7", phone: "6041234567" },
  ]);
  await db.insert(schema.suppliers).values([
    { name: "Distribuidora La Central", company: "La Central S.A.S.", phone: "6045550000" },
  ]);
  console.log(`Seed listo: ${prods.length} productos, 3 usuarios.`);
}

main().then(() => client.end()).catch(async (e) => { console.error(e); await client.end(); process.exit(1); });
