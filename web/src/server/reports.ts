import "server-only";
import { productImageUrl } from "@/lib/images";
import { sql } from "drizzle-orm";
import { db } from "@/db";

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
