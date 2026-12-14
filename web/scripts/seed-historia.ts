/**
 * Datos de PRUEBA LOCALES: genera ~45 días de operación (turnos de caja, ventas, compras de reposición)
 * usando los mismos servicios de la app (cobro, caja, compras), y luego fecha cada registro en su día.
 * Sirve para ver las gráficas del Resumen con datos. Cajera ficticia: "Lucía Turno Tarde" (sin acceso).
 *
 *   npm run db:seed:historia      (se niega a correr dos veces)
 */
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { client, db, schema } from "../src/db";
import { checkout } from "../src/server/sales";
import { closeCash, openCash, sessionMoves } from "../src/server/cash";
import { createPurchase } from "../src/server/purchases";
import { expectedCash } from "../src/domain/cash";
import type { SessionUser } from "../src/server/auth";

const DAYS = 45;
const TZ = "America/Bogota";

// PRNG con semilla: la misma historia cada vez
let seed = 20261214;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

/** Hora local de Bogotá → timestamp; afluencia con picos a media mañana y al final de la tarde. */
function at(daysAgo: number, minutes: number) {
  return sql`((now() at time zone ${TZ})::date - ${daysAgo}::int + make_interval(mins => ${minutes}::int)) at time zone ${TZ}`;
}
function saleMinute() {
  const peaks = [[10 * 60, 70], [13 * 60, 50], [18 * 60 + 30, 80]] as const;
  const [mu, sd] = rnd() < 0.15 ? [int(8 * 60, 20 * 60), 1] : pick([...peaks]);
  const g = (rnd() + rnd() + rnd() - 1.5) * sd;
  return Math.max(7 * 60 + 5, Math.min(21 * 60 + 15, Math.round(mu + g)));
}

async function main() {
  const [exists] = await db.select().from(schema.users).where(eq(schema.users.email, "lucia@mitiendita.local"));
  if (exists) throw new Error("La historia de prueba ya existe (usuario lucia@mitiendita.local). Para regenerarla: npm run db:seed y vuelve a correr.");
  const [buyerRow] = await db.select().from(schema.users).where(eq(schema.users.role, "comprador")).limit(1);
  const [supplier] = await db.select().from(schema.suppliers).limit(1);
  if (!buyerRow || !supplier) throw new Error("Primero corre npm run db:seed");
  const [lu] = await db.insert(schema.users).values({ name: "Lucía Turno Tarde", email: "lucia@mitiendita.local", role: "cajero", active: false, passwordHash: await bcrypt.hash(randomUUID(), 10) }).returning();
  const cashier: SessionUser = { id: lu.id, name: lu.name, email: lu.email, role: "cajero" };
  const buyer: SessionUser = { id: buyerRow.id, name: buyerRow.name, email: buyerRow.email, role: "comprador" };

  const methods = await db.select().from(schema.paymentMethods).where(eq(schema.paymentMethods.active, true));
  const m = (name: string) => methods.find((x) => x.name === name)!.id;
  const customers = await db.select({ id: schema.customers.id }).from(schema.customers);
  const all = await db.select().from(schema.products).where(eq(schema.products.active, true));
  // Popularidad: unos pocos productos se venden mucho (como en una tienda real)
  const weighted = all.flatMap((p, i) => Array(1 + ((i * 7) % 5 === 0 ? 6 : (i * 3) % 4)).fill(p.id) as number[]);

  let sales = 0, purchases = 0;
  for (let d = DAYS; d >= 1; d--) {
    const dow = new Date(Date.now() - d * 864e5).getUTCDay();
    // Reposición los lunes y jueves: compra a proveedor de lo que esté bajo
    if (dow === 1 || dow === 4) {
      const low = await db.select().from(schema.products).where(and(eq(schema.products.active, true), sql`${schema.products.stock} < ${schema.products.minStock} * 3 + 6`));
      if (low.length) {
        const r = await createPurchase(buyer, {
          supplierId: supplier.id, invoiceRef: `FV-H${String(DAYS - d + 1).padStart(3, "0")}`,
          lines: low.slice(0, 40).map((p) => ({ productId: p.id, quantity: int(24, 48), unitCost: Math.max(p.cost, 100) })),
        });
        const ts = at(d, 6 * 60 + 40);
        await db.execute(sql`update purchases set created_at = ${ts} where id = ${r.purchaseId}`);
        await db.execute(sql`update stock_movements set created_at = ${ts} where ref_type = 'purchase' and ref_id = ${r.purchaseId}`);
        await db.execute(sql`update audit_log set created_at = ${ts} where entity = 'purchase' and entity_id = ${r.purchaseId}`);
        purchases++;
      }
    }

    const opening = 100_000_00;
    const sess = await openCash(cashier, opening);
    const sid = sess.id;
    const n = (dow === 0 || dow === 6 ? int(18, 28) : int(10, 20)) + (DAYS - d > 30 ? 3 : 0);
    const stock = new Map((await db.select({ id: schema.products.id, stock: schema.products.stock, price: schema.products.price }).from(schema.products)).map((p) => [p.id, p]));
    for (let i = 0; i < n; i++) {
      const items = new Map<number, number>();
      for (let k = int(1, 4); k > 0; k--) {
        const id = pick(weighted), p = stock.get(id)!;
        const q = (items.get(id) ?? 0) + (rnd() < 0.8 ? 1 : int(2, 3));
        if (p.stock >= q) items.set(id, q);
      }
      if (!items.size) continue;
      const total = [...items].reduce((s, [id, q]) => s + stock.get(id)!.price * q, 0);
      const r = rnd();
      const cashTender = Math.ceil(total / 100 / pick([1000, 2000, 5000, 10000, 50000])) * pick([1000, 2000, 5000, 10000, 50000]) * 100;
      const payments = r < 0.6 ? [{ methodId: m("Efectivo"), amount: Math.max(cashTender, total) }]
        : r < 0.82 ? [{ methodId: m("Transferencia"), amount: total, channel: pick(["Nequi", "Nequi", "Daviplata", "Bancolombia"]) }]
        : r < 0.96 ? [{ methodId: m("Datáfono"), amount: total }]
        : [{ methodId: m("Transferencia"), amount: Math.floor(total / 2), channel: "Nequi" }, { methodId: m("Efectivo"), amount: total - Math.floor(total / 2) }];
      const res = await checkout(cashier, {
        checkoutId: randomUUID(), items: [...items].map(([productId, quantity]) => ({ productId, quantity })), payments,
        customerId: customers.length && rnd() < 0.12 ? pick(customers).id : null,
      });
      for (const [id, q] of items) stock.get(id)!.stock -= q;
      const ts = at(d, saleMinute());
      await db.execute(sql`update sales set created_at = ${ts} where id = ${res.saleId}`);
      await db.execute(sql`update cash_moves set created_at = ${ts} where sale_id = ${res.saleId}`);
      await db.execute(sql`update stock_movements set created_at = ${ts} where ref_type = 'sale' and ref_id = ${res.saleId}`);
      await db.execute(sql`update audit_log set created_at = ${ts} where entity = 'sale' and entity_id = ${res.saleId}`);
      sales++;
    }
    const expected = expectedCash(await sessionMoves(sid));
    const counted = rnd() < 0.15 ? expected - pick([1000_00, 2000_00, 500_00]) : expected;
    await closeCash(cashier, counted, counted === expected ? "Cuadró" : "Faltó sencillo");
    await db.execute(sql`update cash_sessions set opened_at = ${at(d, 6 * 60 + 55)}, closed_at = ${at(d, 21 * 60 + 30)} where id = ${sid}`);
    await db.execute(sql`update cash_moves set created_at = ${at(d, 6 * 60 + 55)} where session_id = ${sid} and type = 'opening'`);
    await db.execute(sql`update audit_log set created_at = ${at(d, 21 * 60 + 30)} where entity = 'cash_session' and entity_id = ${sid} and action = 'close'`);
    await db.execute(sql`update audit_log set created_at = ${at(d, 6 * 60 + 55)} where entity = 'cash_session' and entity_id = ${sid} and action = 'open'`);
    process.stdout.write(".");
  }
  console.log(`\nHistoria de prueba: ${DAYS} días, ${sales} ventas, ${purchases} compras de reposición.`);
}

main().then(() => client.end()).catch(async (e) => { console.error(e); await client.end(); process.exit(1); });
