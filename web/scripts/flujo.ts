/* Prueba de integración del flujo de negocio contra la BD local. Ejecutar: npm run test:flujo (luego npm run db:seed para limpiar). */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, schema } from "../src/db";
import { checkout, createReturn, voidSale, adjustStock } from "../src/server/sales";
import { openCash, closeCash, cashInOut } from "../src/server/cash";
import type { SessionUser } from "../src/server/auth";

const ok = (m: string) => console.log("  ✓", m);
async function expectErr(p: Promise<unknown>, code: string) {
  try { await p; } catch (e) { assert.equal((e as { code: string }).code, code); return; }
  assert.fail(`se esperaba error ${code}`);
}
const stockOf = async (id: number) => (await db.select().from(schema.products).where(eq(schema.products.id, id)))[0].stock;

async function main() {
  const us = await db.select().from(schema.users);
  const u = (r: string): SessionUser => { const x = us.find((y) => y.role === r)!; return { id: x.id, name: x.name, email: x.email, role: x.role }; };
  const admin = u("admin"), cajero = u("cajero");
  const [cash, card] = await db.select().from(schema.paymentMethods).orderBy(schema.paymentMethods.id);
  const arroz = 1, aceite = 3;

  await expectErr(checkout(cajero, { checkoutId: randomUUID(), items: [{ productId: arroz, quantity: 1 }], payments: [{ methodId: cash.id, amount: 2900_00 }] }), "no_cash");
  ok("no se cobra sin caja abierta");
  await openCash(cajero, 100_000_00);
  await expectErr(openCash(cajero, 0), "already_open");
  ok("un solo turno abierto por usuario");

  const s0 = await stockOf(arroz);
  const id = randomUUID();
  const input = { checkoutId: id, items: [{ productId: arroz, quantity: 2 }, { productId: aceite, quantity: 1 }], payments: [{ methodId: card.id, amount: 10_000_00 }, { methodId: cash.id, amount: 10_000_00 }] };
  const r1 = await checkout(cajero, input);
  assert.equal(r1.total, 2 * 2900_00 + 12900_00);
  assert.equal(r1.change, 20_000_00 - r1.total);
  assert.equal(await stockOf(arroz), s0 - 2);
  ok(`venta #${r1.saleId} total ${r1.total / 100}, vuelto ${r1.change / 100}, stock descontado`);

  const [r2, r3] = await Promise.all([checkout(cajero, input), checkout(cajero, input)]);
  assert.ok(r2.replayed && r3.replayed && r2.saleId === r1.saleId);
  assert.equal(await stockOf(arroz), s0 - 2);
  ok("reenvío doble del mismo cobro no duplica venta ni stock (R16)");
  await expectErr(checkout(admin, input), "forbidden");
  ok("otro usuario no puede reclamar el cobro");

  await expectErr(checkout(cajero, { checkoutId: randomUUID(), items: [{ productId: arroz, quantity: 1, discount: 100 }], payments: [{ methodId: cash.id, amount: 5000_00 }] }), "forbidden");
  ok("cajero no puede aplicar descuentos");
  await expectErr(checkout(cajero, { checkoutId: randomUUID(), items: [{ productId: 21, quantity: 1 }], payments: [{ methodId: cash.id, amount: 10000_00 }] }), "stock");
  ok("producto agotado → error que nombra el producto");
  await expectErr(checkout(cajero, { checkoutId: randomUUID(), items: [{ productId: arroz, quantity: 1 }], payments: [{ methodId: card.id, amount: 5000_00 }] }), "exceso_sin_efectivo");
  await expectErr(checkout(cajero, { checkoutId: randomUUID(), items: [{ productId: arroz, quantity: 1 }], payments: [{ methodId: cash.id, amount: 1000_00 }] }), "faltante");
  ok("validaciones de pago (faltante, exceso sin efectivo)");

  const lines = await db.select().from(schema.saleLines).where(eq(schema.saleLines.saleId, r1.saleId));
  const arrozLine = lines.find((l) => l.productId === arroz)!;
  await expectErr(createReturn(cajero, { token: randomUUID(), saleId: r1.saleId, items: [{ lineId: arrozLine.id, quantity: 1 }], reason: "Cliente cambió de opinión", refundMethodId: cash.id }), "forbidden");
  ok("cajero no puede hacer devoluciones (requiere admin)");
  await openCash(admin, 50_000_00);
  const tok = randomUUID();
  const ret = await createReturn(admin, { token: tok, saleId: r1.saleId, items: [{ lineId: arrozLine.id, quantity: 1 }], reason: "Bolsa rota al entregar", refundMethodId: cash.id });
  const retAgain = await createReturn(admin, { token: tok, saleId: r1.saleId, items: [{ lineId: arrozLine.id, quantity: 1 }], reason: "Bolsa rota al entregar", refundMethodId: cash.id });
  assert.equal(ret.total, 2900_00);
  assert.ok(retAgain.replayed);
  assert.equal(await stockOf(arroz), s0 - 1);
  ok("devolución parcial con neto congelado e idempotente; stock repuesto");
  await expectErr(createReturn(admin, { token: randomUUID(), saleId: r1.saleId, items: [{ lineId: arrozLine.id, quantity: 2 }], reason: "Intento de devolver de más", refundMethodId: cash.id }), "exceeds_pending");
  ok("no se devuelve más de lo pendiente");
  await expectErr(voidSale(admin, r1.saleId, "Prueba de anulación con devolución"), "has_returns");
  ok("no se anula una venta con devoluciones");

  const r4 = await checkout(cajero, { checkoutId: randomUUID(), items: [{ productId: aceite, quantity: 1 }], payments: [{ methodId: cash.id, amount: 20_000_00 }] });
  const sAceite = await stockOf(aceite);
  await expectErr(voidSale(cajero, r4.saleId, "Me equivoqué de producto"), "forbidden");
  await voidSale(admin, r4.saleId, "Cliente no tenía dinero completo");
  assert.equal(await stockOf(aceite), sAceite + 1);
  assert.deepEqual(await voidSale(admin, r4.saleId, "Cliente no tenía dinero completo"), { already: true });
  ok("anulación solo admin, repone stock, idempotente");

  await expectErr(adjustStock(cajero, arroz, 5, "conteo"), "forbidden");
  await expectErr(adjustStock(admin, arroz, -10_000, "merma"), "stock");
  await adjustStock(admin, arroz, -1, "Paquete roto en bodega");
  ok("ajustes: solo admin/comprador, nunca stock negativo");

  await cashInOut(cajero, "cash_out", 5_000_00, "Pago de domicilio");
  // esperado = 100.000 + efectivo aplicado venta1 + venta r4 − anulación r4 − salida
  const cashApplied1 = 10_000_00 - r1.change;
  const expected = 100_000_00 + cashApplied1 + 12900_00 - 12900_00 - 5_000_00;
  const close = await closeCash(cajero, expected - 1_000_00, "");
  assert.equal(close.expected, expected);
  assert.equal(close.status, "faltante");
  ok(`arqueo: esperado ${expected / 100}, faltante ${-close.difference / 100}`);

  const moves = await db.select().from(schema.stockMovements);
  const audits = await db.select().from(schema.auditLog);
  assert.ok(moves.every((m) => m.after === m.before + m.delta && m.after >= 0));
  ok(`kardex consistente (${moves.length} movimientos) y ${audits.length} eventos de auditoría`);
  console.log("\nFlujo completo OK");
}
main().then(() => process.exit(0)).catch((e) => { console.error("FALLÓ:", e); process.exit(1); });
