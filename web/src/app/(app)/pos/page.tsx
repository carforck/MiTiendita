import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requirePage } from "@/server/auth";
import { openSessionOf } from "@/server/cash";
import { can } from "@/domain/permissions";
import { methodQrUrl, productImageUrl } from "@/lib/images";
import { PosClient as Pos } from "./pos-client";
import { whatsappEnabled } from "@/server/whatsapp";

export const metadata = { title: "Vender" };

export default async function PosPage() {
  const user = await requirePage("sale.create");
  const [products, categories, methods, customers, session] = await Promise.all([
    db
      .select({ id: schema.products.id, code: schema.products.code, name: schema.products.name, icon: schema.products.icon, price: schema.products.price, stock: schema.products.stock, minStock: schema.products.minStock, categoryId: schema.products.categoryId, imageAt: schema.products.imageAt, aliases: schema.products.aliases })
      .from(schema.products)
      .where(eq(schema.products.active, true))
      .orderBy(asc(schema.products.name)),
    db.select().from(schema.categories).where(eq(schema.categories.active, true)).orderBy(asc(schema.categories.id)),
    db.select().from(schema.paymentMethods).where(eq(schema.paymentMethods.active, true)).orderBy(asc(schema.paymentMethods.id)),
    db.select({
      id: schema.customers.id, name: schema.customers.name, docId: schema.customers.docId, phone: schema.customers.phone,
      creditEnabled: schema.customers.creditEnabled, creditLimit: schema.customers.creditLimit, creditBalance: schema.customers.creditBalance,
    }).from(schema.customers).where(eq(schema.customers.active, true)).orderBy(asc(schema.customers.name)),
    openSessionOf(user.id),
  ]);
  return (
    <Pos
      products={products.map(({ imageAt, ...p }) => ({ ...p, imageUrl: productImageUrl(p.id, imageAt) }))}
      categories={categories}
      methods={methods.map((m) => ({
        id: m.id, name: m.name, kind: m.kind, icon: m.icon, channels: m.channels, asksReference: m.asksReference,
        qrUrl: m.kind === "cash" ? null : methodQrUrl(m.id, m.qrAt), payKey: m.kind === "cash" ? null : m.payKey, payHolder: m.kind === "cash" ? null : m.payHolder,
      }))}
      customers={customers}
      cashOpen={!!session}
      canDiscount={can(user.role, "sale.discount")}
      canCredit={can(user.role, "credit.sell")}
      canExpense={can(user.role, "expense.create")}
      cashier={user.name}
      waDirect={whatsappEnabled()}
    />
  );
}
