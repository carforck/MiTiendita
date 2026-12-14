/**
 * Datos de PRUEBA LOCALES (aditivo): unos pocos gastos y pagos a proveedores en días pasados para ver el Resumen
 * (gastos por categoría, utilidad, pendientes). Usa los mismos servicios de la app y luego fecha cada registro.
 * Se pagan por "transferencia u otro" porque los turnos de la historia ya están cerrados (no se tocan sus arqueos).
 *
 *   npm run db:seed:gastos      (requiere db:seed:historia; se niega a correr dos veces)
 */
import { eq, sql } from "drizzle-orm";
import { client, db, schema } from "../src/db";
import { createExpense, reviewExpense } from "../src/server/expenses";
import type { ExpenseInput } from "../src/domain/expenses";
import type { SessionUser } from "../src/server/auth";

const TZ = "America/Bogota";
const at = (daysAgo: number, minutes: number) =>
  sql`((now() at time zone ${TZ})::date - ${daysAgo}::int + make_interval(mins => ${minutes}::int)) at time zone ${TZ}`;

async function main() {
  const [lu] = await db.select().from(schema.users).where(eq(schema.users.email, "lucia@mitiendita.local"));
  const [ad] = await db.select().from(schema.users).where(eq(schema.users.email, "admin@mitiendita.local"));
  if (!lu || !ad) throw new Error("Primero corre npm run db:seed y npm run db:seed:historia");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.expenses).where(eq(schema.expenses.userId, lu.id));
  if (n > 0) throw new Error("Los gastos de prueba ya existen (hay gastos de Lucía).");
  const [lacteos] = await db.select().from(schema.suppliers).where(eq(schema.suppliers.name, "Lácteos del Valle"));
  const lucia: SessionUser = { id: lu.id, name: lu.name, email: lu.email, role: "cajero" };
  const admin: SessionUser = { id: ad.id, name: ad.name, email: ad.email, role: "admin" };

  const e = (category: string, description: string, pesos: number): ExpenseInput => ({ kind: "expense", category, description, amount: pesos * 100, paidFrom: "other" });
  const plan: { d: number; who: SessionUser; input: ExpenseInput; review?: ["approve" | "reject", string] }[] = [
    { d: 40, who: admin, input: e("arriendo", "Arriendo del local", 1_200_000), review: ["approve", ""] },
    { d: 38, who: admin, input: e("servicios", "Recibo de energía", 185_000), review: ["approve", ""] },
    { d: 33, who: lucia, input: e("transporte", "Domicilio de pedido grande", 8_000), review: ["approve", ""] },
    { d: 28, who: lucia, input: e("insumos", "Bolsas plásticas x500", 35_000), review: ["approve", ""] },
    { d: 25, who: admin, input: e("personal", "Pago auxiliar fin de semana", 120_000), review: ["approve", ""] },
    {
      d: 20, who: lucia, review: ["approve", "Factura verificada"],
      input: lacteos
        ? { kind: "supplier_payment", supplierId: lacteos.id, invoiceRef: "LV-2231", amount: 240_000_00, paidFrom: "other" }
        : { kind: "supplier_payment", supplierName: "Lácteos del Valle", invoiceRef: "LV-2231", amount: 240_000_00, paidFrom: "other" },
    },
    { d: 14, who: admin, input: e("servicios", "Recibo de agua", 96_000), review: ["approve", ""] },
    { d: 10, who: admin, input: e("arriendo", "Arriendo del local", 1_200_000), review: ["approve", ""] },
    { d: 8, who: lucia, input: e("mantenimiento", "Arreglo de la nevera de lácteos", 150_000), review: ["approve", ""] },
    { d: 5, who: lucia, input: e("imprevistos", "Vidrio roto de la vitrina", 60_000), review: ["reject", "Lo asume el vidriero por garantía; revisar con Lucía"] },
    { d: 3, who: lucia, input: e("insumos", "Productos de aseo", 42_000), review: ["approve", ""] },
    { d: 2, who: lucia, input: { kind: "supplier_payment", supplierName: "Panadería El Trigal", description: "Pan de la semana", amount: 54_000_00, paidFrom: "other" } },
    { d: 1, who: lucia, input: e("transporte", "Domicilios del día", 12_000) },
  ];

  for (const p of plan) {
    const { id } = await createExpense(p.who, p.input);
    const ts = at(p.d, 10 * 60 + (id % 7) * 37);
    await db.execute(sql`update expenses set created_at = ${ts} where id = ${id}`);
    await db.execute(sql`update audit_log set created_at = ${ts} where entity = 'expense' and entity_id = ${id} and action = 'create'`);
    if (p.review) {
      await reviewExpense(admin, id, p.review[0], p.review[1]);
      const rts = at(p.d - 1 < 0 ? 0 : p.d - 1, 8 * 60);
      await db.execute(sql`update expenses set reviewed_at = ${rts} where id = ${id}`);
      await db.execute(sql`update audit_log set created_at = ${rts} where entity = 'expense' and entity_id = ${id} and action = ${p.review[0]}`);
    }
  }
  console.log(`Listo: ${plan.length} gastos/pagos de prueba.`);
}

main().then(() => client.end()).catch(async (e) => { console.error(e); await client.end(); process.exit(1); });
