import "server-only";
import { productImageUrl } from "@/lib/images";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { receivablesSummary } from "./credit";

const TZ = "America/Bogota";
type Row = Record<string, unknown>;
const rows = async <T extends Row>(q: ReturnType<typeof sql>) => (await db.execute(q)) as unknown as T[];
const n = (v: unknown) => Number(v ?? 0);

/** Ventas netas = ventas completadas − devoluciones imputadas al período en que se registran. */
export async function dashboard(userId: number | null) {
  const own = userId === null ? sql`true` : sql`s.user_id = ${userId}`;
  const day = sql`(now() at time zone ${TZ})::date`;
  const [today] = await rows<{ count: number; total: number; cost: number }>(sql`
    select count(*) as count, coalesce(sum(total),0) as total, coalesce(sum(cost),0) as cost
    from sales s where s.status='completed' and (s.created_at at time zone ${TZ})::date = ${day} and ${own}`);
  const [todayRet] = await rows<{ total: number; cost: number }>(sql`
    select coalesce(sum(ri.amount),0) as total, coalesce(sum(ri.quantity * sl.unit_cost),0) as cost
    from sale_return_items ri join sale_returns r on r.id=ri.return_id join sale_lines sl on sl.id=ri.sale_line_id join sales s on s.id=r.sale_id
    where (r.created_at at time zone ${TZ})::date = ${day} and ${own}`);
  const [month] = await rows<{ total: number }>(sql`
    select (select coalesce(sum(total),0) from sales s where s.status='completed' and date_trunc('month', s.created_at at time zone ${TZ}) = date_trunc('month', now() at time zone ${TZ}) and ${own})
         - (select coalesce(sum(r.total),0) from sale_returns r join sales s on s.id=r.sale_id where date_trunc('month', r.created_at at time zone ${TZ}) = date_trunc('month', now() at time zone ${TZ}) and ${own}) as total`);
  const series = await rows<{ day: string; total: number }>(sql`
    select to_char(d, 'YYYY-MM-DD') as day,
      coalesce((select sum(total) from sales s where s.status='completed' and (s.created_at at time zone ${TZ})::date = d and ${own}),0)
      - coalesce((select sum(r.total) from sale_returns r join sales s on s.id=r.sale_id where (r.created_at at time zone ${TZ})::date = d and ${own}),0) as total
    from generate_series(${day} - 6, ${day}, interval '1 day') d order by d`);
  const byMethod = await rows<{ name: string; total: number }>(sql`
    select m.name, coalesce(sum(p.applied),0) as total from payment_methods m
    left join sale_payments p on p.method_id=m.id and exists (select 1 from sales s where s.id=p.sale_id and s.status='completed' and (s.created_at at time zone ${TZ})::date = ${day} and ${own})
    group by m.id, m.name order by m.id`);
  const top = await rows<{ id: number; image_at: string | null; name: string; qty: number; total: number; icon: string; color: string }>(sql`
    select p.id, p.image_at, p.name, coalesce(p.icon, c.icon) as icon, c.color, sum(sl.quantity - sl.returned_qty) as qty, sum(sl.net - sl.returned_amount) as total
    from sale_lines sl join sales s on s.id=sl.sale_id join products p on p.id=sl.product_id join categories c on c.id=p.category_id
    where s.status='completed' and s.created_at >= now() - interval '30 days' and ${own}
    group by p.id, p.name, p.icon, p.image_at, c.icon, c.color order by total desc limit 5`);
  const lowStock = await rows<{ id: number; image_at: string | null; name: string; stock: number; min_stock: number; icon: string; color: string }>(sql`
    select p.id, p.image_at, p.name, p.stock, p.min_stock, coalesce(p.icon, c.icon) as icon, c.color
    from products p join categories c on c.id=p.category_id where p.active and p.stock <= p.min_stock order by p.stock asc, p.name limit 8`);
  const openCash = await rows<{ id: number; name: string; opened_at: string }>(sql`
    select c.id, u.name, c.opened_at from cash_sessions c join users u on u.id=c.user_id where c.closed_at is null order by c.id`);

  const netToday = n(today.total) - n(todayRet.total);
  return {
    today: { count: n(today.count), net: netToday, returns: n(todayRet.total), margin: netToday - (n(today.cost) - n(todayRet.cost)) },
    month: n(month.total),
    series: series.map((r) => ({ day: r.day, total: n(r.total) })),
    byMethod: byMethod.map((r) => ({ name: r.name, total: n(r.total) })),
    top: top.map((r) => ({ name: r.name, image: productImageUrl(r.id, r.image_at), icon: r.icon, color: r.color, qty: n(r.qty), total: n(r.total) })),
    lowStock: lowStock.map((r) => ({ id: r.id, name: r.name, image: productImageUrl(r.id, r.image_at), icon: r.icon, color: r.color, stock: n(r.stock), minStock: n(r.min_stock) })),
    openCash: openCash.map((r) => ({ id: r.id, name: r.name, openedAt: new Date(r.opened_at) })),
  };
}

export type Range = "hoy" | "7d" | "30d" | "mes";
export const RANGES: { id: Range; label: string }[] = [
  { id: "hoy", label: "Hoy" }, { id: "7d", label: "7 días" }, { id: "30d", label: "30 días" }, { id: "mes", label: "Este mes" },
];

/**
 * Tablero por período (fechas locales de Bogotá, ambos extremos incluidos) comparado con el período anterior
 * de la misma duración. Ventas netas = ventas completadas − devoluciones registradas en el período.
 */
export async function dashboardRange(userId: number | null, range: Range) {
  const own = userId === null ? sql`true` : sql`s.user_id = ${userId}`;
  const today = sql`(now() at time zone ${TZ})::date`;
  const start = range === "hoy" ? today : range === "7d" ? sql`(${today} - 6)` : range === "30d" ? sql`(${today} - 29)` : sql`(date_trunc('month', ${today})::date)`;
  const [{ from, to, len }] = await rows<{ from: string; to: string; len: number }>(sql`select to_char(${start}, 'YYYY-MM-DD') as from, to_char(${today}, 'YYYY-MM-DD') as to, (${today} - ${start} + 1) as len`);
  const days = n(len);
  // Límites como timestamptz para que Postgres use el índice de created_at
  const lo = (d: ReturnType<typeof sql>) => sql`((${d})::timestamp at time zone ${TZ})`;
  const curLo = lo(sql`${from}::date`), curHi = lo(sql`${to}::date + 1`);
  const prevLo = lo(sql`${from}::date - ${days}::int`), prevHi = curLo;
  const local = (col: ReturnType<typeof sql>) => sql`(${col} at time zone ${TZ})`;

  const totals = async (A: ReturnType<typeof sql>, B: ReturnType<typeof sql>) => {
    const [r] = await rows<{ count: number; total: number; cost: number; ret: number; ret_cost: number }>(sql`
      with sv as (select count(*) as count, coalesce(sum(total),0) as total, coalesce(sum(cost),0) as cost
                  from sales s where s.status='completed' and s.created_at >= ${A} and s.created_at < ${B} and ${own}),
           rt as (select coalesce(sum(ri.amount),0) as ret, coalesce(sum(ri.quantity * sl.unit_cost),0) as ret_cost
                  from sale_returns r join sale_return_items ri on ri.return_id=r.id join sale_lines sl on sl.id=ri.sale_line_id join sales s on s.id=r.sale_id
                  where r.created_at >= ${A} and r.created_at < ${B} and ${own})
      select * from sv, rt`);
    const net = n(r.total) - n(r.ret);
    return { count: n(r.count), net, returns: n(r.ret), margin: net - (n(r.cost) - n(r.ret_cost)) };
  };

  // Gastos del período: solo los aprobados restan a la utilidad. Los pagos a proveedores NO son gasto
  // (pagan mercancía): se muestran aparte. Los rechazados no cuentan (quedan "a revisar").
  const ownE = userId === null ? sql`true` : sql`e.user_id = ${userId}`;
  const expenseTotals = async (A: ReturnType<typeof sql>, B: ReturnType<typeof sql>) => {
    const [r] = await rows<{ approved: number; supplier_cash: number; supplier_rejected: number; supplier_other: number }>(sql`
      select coalesce(sum(amount) filter (where kind='expense' and status='approved'),0) as approved,
             coalesce(sum(amount) filter (where kind='supplier_payment' and paid_from in ('drawer','fund')),0) as supplier_cash,
             coalesce(sum(amount) filter (where kind='supplier_payment' and status='rejected' and paid_from in ('drawer','fund')),0) as supplier_rejected,
             coalesce(sum(amount) filter (where kind='supplier_payment' and status<>'rejected' and paid_from='other'),0) as supplier_other
      from expenses e where e.created_at >= ${A} and e.created_at < ${B} and ${ownE}`);
    return { approved: n(r.approved), supplierCash: n(r.supplier_cash), supplierRejected: n(r.supplier_rejected), supplierOther: n(r.supplier_other) };
  };

  const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
  const [curExp, prevExp, expByCat, [pendingRow]] = await Promise.all([
    expenseTotals(curLo, curHi),
    expenseTotals(prevLo, prevHi),
    rows<{ category: string; total: number }>(sql`
      select category, sum(amount) as total from expenses e
      where kind='expense' and status='approved' and e.created_at >= ${curLo} and e.created_at < ${curHi} and ${ownE}
      group by category order by total desc`),
    rows<{ count: number; total: number }>(sql`select count(*) as count, coalesce(sum(amount),0) as total from expenses e where status='pending' and ${ownE}`),
  ]);
  const [cur, prev, salesBy, retBy, byMethodRows, byChannelRows, byCategoryRows, byHourRows, topRows, low, receivables] = await Promise.all([
    totals(curLo, curHi),
    totals(prevLo, prevHi),
    // Ventas agrupadas por día o por hora (según el período)
    rows<{ k: string; total: number; count: number }>(sql`
      select ${range === "hoy" ? sql`extract(hour from ${local(sql`s.created_at`)})::int::text` : sql`to_char(${local(sql`s.created_at`)}, 'YYYY-MM-DD')`} as k, sum(total) as total, count(*) as count
      from sales s where s.status='completed' and s.created_at >= ${curLo} and s.created_at < ${curHi} and ${own} group by 1`),
    rows<{ k: string; total: number }>(sql`
      select ${range === "hoy" ? sql`extract(hour from ${local(sql`r.created_at`)})::int::text` : sql`to_char(${local(sql`r.created_at`)}, 'YYYY-MM-DD')`} as k, sum(r.total) as total
      from sale_returns r join sales s on s.id=r.sale_id where r.created_at >= ${curLo} and r.created_at < ${curHi} and ${own} group by 1`),
    rows<{ name: string; total: number }>(sql`
      select m.name, coalesce(x.total,0) as total from payment_methods m left join (
        select p.method_id, sum(p.applied) as total from sale_payments p join sales s on s.id=p.sale_id
        where s.status='completed' and s.created_at >= ${curLo} and s.created_at < ${curHi} and ${own} group by p.method_id
      ) x on x.method_id=m.id order by total desc, m.id`),
    rows<{ channel: string; total: number }>(sql`
      select coalesce(p.channel, 'Sin canal') as channel, sum(p.applied) as total from sale_payments p join sales s on s.id=p.sale_id
      join payment_methods m on m.id=p.method_id
      where m.channels is not null and s.status='completed' and s.created_at >= ${curLo} and s.created_at < ${curHi} and ${own}
      group by 1 order by total desc`),
    rows<{ name: string; color: string; icon: string; total: number }>(sql`
      select coalesce(c.name, 'Sin categoría') as name, coalesce(c.color, 'gray') as color, coalesce(c.icon, 'package') as icon, sum(sl.net - sl.returned_amount) as total
      from sales s join sale_lines sl on sl.sale_id=s.id left join products p on p.id=sl.product_id
      left join categories c on c.id=coalesce(sl.category_id, p.category_id) -- la venta rápida trae su categoría (o ninguna)
      where s.status='completed' and s.created_at >= ${curLo} and s.created_at < ${curHi} and ${own}
      group by c.id, c.name, c.color, c.icon order by total desc`),
    rows<{ h: number; count: number }>(sql`
      select extract(hour from ${local(sql`s.created_at`)})::int as h, count(*) as count
      from sales s where s.status='completed' and s.created_at >= ${curLo} and s.created_at < ${curHi} and ${own} group by 1`),
    rows<{ id: number; image_at: string | null; name: string; icon: string; color: string; qty: number; total: number }>(sql`
      select p.id, p.image_at, p.name, coalesce(p.icon, c.icon) as icon, c.color, sum(sl.quantity - sl.returned_qty) as qty, sum(sl.net - sl.returned_amount) as total
      from sales s join sale_lines sl on sl.sale_id=s.id join products p on p.id=sl.product_id join categories c on c.id=p.category_id
      where s.status='completed' and s.created_at >= ${curLo} and s.created_at < ${curHi} and ${own}
      group by p.id, c.icon, c.color order by total desc limit 6`),
    lowStockAndCash(),
    receivablesSummary(), // fiado: lo que deben los clientes hoy (no depende del período)
  ]);

  // Serie del período anterior alineada con la actual (misma hora de ayer, o el día en la misma posición),
  // ventas netas de devoluciones, para la comparación tenue de la gráfica.
  const prevKey = (col: ReturnType<typeof sql>) => range === "hoy"
    ? sql`extract(hour from ${local(col)})::int`
    : sql`((${local(col)})::date - (${from}::date - ${days}::int))`;
  const prevRows = await rows<{ k: number; total: number }>(sql`
    select k, sum(t) as total from (
      select ${prevKey(sql`s.created_at`)} as k, s.total as t from sales s
      where s.status='completed' and s.created_at >= ${prevLo} and s.created_at < ${prevHi} and ${own}
      union all
      select ${prevKey(sql`r.created_at`)} as k, -r.total as t from sale_returns r join sales s on s.id=r.sale_id
      where r.created_at >= ${prevLo} and r.created_at < ${prevHi} and ${own}
    ) x group by k`);
  const pBy = new Map(prevRows.map((r) => [n(r.k), n(r.total)]));

  // Fiado del período: lo que se vendió fiado (ventas vigentes) y lo que abonaron los clientes
  const [cp] = await rows<{ sold: number; paid: number; over: number }>(sql`
    select (select coalesce(sum(credit_amount),0) from sales where status='completed' and created_at >= ${curLo} and created_at < ${curHi}) as sold,
           (select coalesce(sum(amount),0) from customer_credit_moves where type='payment' and created_at >= ${curLo} and created_at < ${curHi}) as paid,
           (select count(*) from customers where credit_balance > credit_limit and credit_balance > 0) as over`);
  const credit = { ...receivables, sold: n(cp?.sold), paid: n(cp?.paid), overLimit: n(cp?.over) };

  const sBy = new Map(salesBy.map((r) => [r.k, r]));
  const rBy = new Map(retBy.map((r) => [r.k, n(r.total)]));
  const keys = range === "hoy"
    ? Array.from({ length: 17 }, (_, i) => String(i + 6))
    : Array.from({ length: days }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
  const series = keys.map((k, i) => ({
    key: k, label: range === "hoy" ? hourLabel(Number(k)) : k, total: n(sBy.get(k)?.total) - (rBy.get(k) ?? 0), count: n(sBy.get(k)?.count),
    prev: pBy.get(range === "hoy" ? Number(k) : i) ?? 0,
  }));
  const hBy = new Map(byHourRows.map((r) => [n(r.h), n(r.count)]));
  const byHour = Array.from({ length: 17 }, (_, i) => i + 6).map((h) => ({ key: String(h), label: hourLabel(h), total: (hBy.get(h) ?? 0) / days, count: hBy.get(h) ?? 0 }));

  return {
    range, from, to, days, cur, prev, series, byHour, receivables, credit,
    expenses: {
      cur: curExp, prev: prevExp,
      byCategory: expByCat.map((r) => ({ category: r.category, total: n(r.total) })),
      pending: { count: n(pendingRow?.count), total: n(pendingRow?.total) },
      profit: cur.margin - curExp.approved,
      prevProfit: prev.margin - prevExp.approved,
    },
    byMethod: byMethodRows.map((r) => ({ name: r.name, total: n(r.total) })),
    byChannel: byChannelRows.map((r) => ({ name: r.channel, total: n(r.total) })),
    byCategory: byCategoryRows.map((r) => ({ name: r.name, color: r.color, icon: r.icon, total: n(r.total) })),
    top: topRows.map((r) => ({ id: r.id, name: r.name, icon: r.icon, color: r.color, image: productImageUrl(r.id, r.image_at), qty: n(r.qty), total: n(r.total) })),
    ...low,
  };
}

export async function lowStockAndCash() {
  const [lowStock, openCash] = await Promise.all([
    rows<{ id: number; image_at: string | null; name: string; stock: number; min_stock: number; icon: string; color: string }>(sql`
      select p.id, p.image_at, p.name, p.stock, p.min_stock, coalesce(p.icon, c.icon) as icon, c.color
      from products p join categories c on c.id=p.category_id where p.active and p.stock <= p.min_stock order by p.stock asc, p.name limit 8`),
    rows<{ id: number; name: string; opened_at: string }>(sql`
      select c.id, u.name, c.opened_at from cash_sessions c join users u on u.id=c.user_id where c.closed_at is null order by c.id`),
  ]);
  return {
    lowStock: lowStock.map((r) => ({ id: r.id, name: r.name, image: productImageUrl(r.id, r.image_at), icon: r.icon, color: r.color, stock: n(r.stock), minStock: n(r.min_stock) })),
    openCash: openCash.map((r) => ({ id: r.id, name: r.name, openedAt: new Date(r.opened_at) })),
  };
}

/** Cuántos productos activos están en o bajo su mínimo (la lista de alertas se corta en 8). */
export async function lowStockCount(): Promise<number> {
  const [r] = await rows<{ n: number }>(sql`select count(*)::int as n from products where active and stock <= min_stock`);
  return n(r?.n);
}

/**
 * Lo de hoy para el banner del Inicio, sea cual sea el período elegido: vendido neto hoy (hora de Bogotá)
 * y la última venta (cuándo, cuánto y quién cobró). Una sola consulta pequeña.
 */
export async function todayGlance(userId: number | null) {
  const own = userId === null ? sql`true` : sql`s.user_id = ${userId}`;
  const lo = sql`(((now() at time zone ${TZ})::date)::timestamp at time zone ${TZ})`;
  const [r] = await rows<{ count: number; total: number; ret: number; last_at: string | null; last_total: number | null; last_by: string | null }>(sql`
    select (select count(*) from sales s where s.status='completed' and s.created_at >= ${lo} and ${own}) as count,
           (select coalesce(sum(total),0) from sales s where s.status='completed' and s.created_at >= ${lo} and ${own}) as total,
           (select coalesce(sum(r.total),0) from sale_returns r join sales s on s.id=r.sale_id where r.created_at >= ${lo} and ${own}) as ret,
           l.created_at as last_at, l.total as last_total, l.name as last_by
    from (select 1) x left join lateral (
      select s.created_at, s.total, u.name from sales s join users u on u.id=s.user_id
      where s.status='completed' and ${own} order by s.created_at desc limit 1
    ) l on true`);
  return {
    count: n(r?.count), net: n(r?.total) - n(r?.ret),
    last: r?.last_at ? { at: new Date(r.last_at), total: n(r.last_total), by: String(r.last_by ?? "") } : null,
  };
}
