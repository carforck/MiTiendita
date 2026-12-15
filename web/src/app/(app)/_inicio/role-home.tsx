import Link from "next/link";
import clsx from "clsx";
import { Boxes, ChevronRight, CircleCheck, ClipboardList, PackagePlus, Receipt, ReceiptText, ShoppingBag, Truck, Users, Wallet, type LucideIcon } from "lucide-react";
import { Clock } from "@/components/clock";
import { IconTile, TINT } from "@/components/icons";
import { Badge, Card } from "@/components/ui";
import { formatDateTime, formatMoney, formatTime } from "@/lib/format";
import type { SessionUser } from "@/server/auth";
import { myProfile } from "@/server/profile";
import { listPurchases } from "@/server/purchases";
import { lowStockAndCash, lowStockCount } from "@/server/reports";

/** Inicio del cajero: cómo va su turno y un acceso grande a Vender. */
export async function CashierHome({ user }: { user: SessionUser }) {
  const p = await myProfile(user);
  const first = user.name.split(" ")[0];
  const avg = p.today.n ? Math.round(p.today.total / p.today.n) : 0;
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-8">
      <Greeting name={first} line="Así va tu turno." />

      {/* Estado del turno: lo primero que el cajero necesita saber */}
      <Card className="overflow-hidden">
        <div className={clsx("flex items-center gap-3 px-5 py-4", p.openShift ? "bg-ok/10" : "bg-warn/10")}>
          <span className={clsx("grid size-10 place-items-center rounded-full text-white", p.openShift ? "bg-ok" : "bg-warn")}><Wallet className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{p.openShift ? "Tu caja está abierta" : "Tu caja está cerrada"}</div>
            <div className="text-sm text-ink-2">{p.openShift ? `Desde las ${formatTime(p.openShift.openedAt)}` : "Ábrela con la base para empezar a cobrar."}</div>
          </div>
          <Link href="/caja" className="shrink-0 rounded-xl bg-surface px-3.5 py-2 text-sm font-medium text-accent shadow-sm">{p.openShift ? "Ver caja" : "Abrir caja"}</Link>
        </div>
        <div className="grid grid-cols-3 divide-x divide-line text-center">
          <Stat label="Vendido hoy" value={formatMoney(p.today.total)} />
          <Stat label="Ventas" value={p.today.n.toLocaleString("es-CO")} />
          <Stat label="Ticket" value={formatMoney(avg)} />
        </div>
      </Card>

      <Link href="/pos" className="flex items-center justify-between rounded-[24px] bg-gradient-to-br from-[#34c759] to-[#1a8f3c] px-6 py-5 text-white shadow-lg shadow-[#34c759]/25 active:scale-[0.99]">
        <span className="flex items-center gap-3"><ShoppingBag className="size-7" /><span><span className="block text-xl font-semibold">Vender</span><span className="block text-sm text-white/85">Escanea o toca los productos</span></span></span>
        <ChevronRight className="size-6" />
      </Link>

      <nav aria-label="Accesos rápidos" className="grid grid-cols-4 gap-2">
        <Quick href="/caja" icon={Wallet} color="orange" label="Caja" />
        <Quick href="/ventas" icon={Receipt} color="blue" label="Mis ventas" />
        <Quick href="/clientes" icon={Users} color="pink" label="Clientes" />
        <Quick href="/gastos" icon={ReceiptText} color="purple" label="Gasto" />
      </nav>

      <Section title="Mis últimas ventas" href="/ventas">
        {p.recent.length === 0 ? <Empty text="Aún no tienes ventas hoy." /> : p.recent.map((s) => (
          <Link key={s.id} href={`/ventas/${s.id}`} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 active:bg-surface-2">
            <span className="text-sm text-ink-2">#{s.id}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{formatDateTime(s.createdAt)}</span>
            {s.status !== "completed" && <Badge tone="danger">Anulada</Badge>}
            <span className="tabular text-sm font-semibold">{formatMoney(s.total)}</span>
          </Link>
        ))}
      </Section>
    </div>
  );
}

/** Inicio del comprador: qué falta en la tienda y las últimas compras. */
export async function BuyerHome({ user }: { user: SessionUser }) {
  const [{ lowStock }, lowCount, purchases] = await Promise.all([lowStockAndCash(), lowStockCount(), listPurchases(5)]);
  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-8">
      <Greeting name={user.name.split(" ")[0]} line="Esto es lo que necesita la tienda." />

      <Link href="/compras/nueva" className="flex items-center justify-between rounded-[24px] bg-gradient-to-br from-[#30b0c7] to-[#1d7f91] px-6 py-5 text-white shadow-lg shadow-[#30b0c7]/25 active:scale-[0.99]">
        <span className="flex items-center gap-3"><Truck className="size-7" /><span><span className="block text-xl font-semibold">Registrar compra</span><span className="block text-sm text-white/85">Sube el stock y actualiza costos</span></span></span>
        <ChevronRight className="size-6" />
      </Link>

      <nav aria-label="Accesos rápidos" className="grid grid-cols-4 gap-2">
        <Quick href="/productos" icon={Boxes} color="amber" label="Productos" />
        <Quick href="/productos/nuevo" icon={PackagePlus} color="green" label="Nuevo" />
        <Quick href="/compras/proveedores" icon={Truck} color="teal" label="Proveedores" />
        <Quick href="/inventario" icon={ClipboardList} color="red" label="Kardex" />
      </nav>

      <Section title={lowCount ? `Por reponer · ${lowCount}` : "Por reponer"} href="/productos">
        {lowStock.length === 0 ? <Empty ok text="Todo el stock está sobre el mínimo." /> : lowStock.map((p) => (
          <Link key={p.id} href={`/productos/${p.id}`} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0 active:bg-surface-2">
            <IconTile name={p.icon} color={p.color} size="sm" image={p.image} />
            <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
            {p.stock === 0 ? <Badge tone="danger">Agotado</Badge> : <Badge tone="warn">{p.stock} / mín {p.minStock}</Badge>}
          </Link>
        ))}
      </Section>

      <Section title="Últimas compras" href="/compras">
        {purchases.length === 0 ? <Empty text="Aún no hay compras registradas." /> : purchases.map((c) => (
          <Link key={c.id} href={`/compras/${c.id}`} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 active:bg-surface-2">
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{c.supplier}</span><span className="block text-xs text-ink-2">{formatDateTime(c.createdAt)} · {c.items} {c.items === 1 ? "producto" : "productos"}</span></span>
            <span className="tabular text-sm font-semibold">{formatMoney(c.total)}</span>
          </Link>
        ))}
      </Section>
    </div>
  );
}

function Greeting({ name, line }: { name: string; line: string }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] font-semibold tracking-tight">Hola, {name} 👋</h1>
        <p className="text-sm text-ink-2">{line}</p>
      </div>
      <Clock variant="compact" className="hidden sm:block" />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <div className="px-2 py-3"><div className="text-xs text-ink-2">{label}</div><div className="tabular truncate text-[17px] font-semibold">{value}</div></div>;
}

function Quick({ href, icon: Icon, color, label }: { href: string; icon: LucideIcon; color: keyof typeof TINT; label: string }) {
  return (
    <Link href={href} className="flex flex-col items-center gap-1.5 rounded-2xl py-2 text-[12px] font-medium active:bg-surface-2">
      <span className={clsx("grid size-12 place-items-center rounded-full text-white shadow-sm", TINT[color].solid)}><Icon className="size-[22px]" /></span>
      {label}
    </Link>
  );
}

function Section({ title, href, children }: { title: string; href: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-2">{title}</h2>
        <Link href={href} className="text-sm text-accent">Ver todo</Link>
      </div>
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">{children}</div>
    </section>
  );
}

function Empty({ text, ok }: { text: string; ok?: boolean }) {
  return <div className="flex items-center gap-2 px-4 py-4 text-sm text-ink-2">{ok && <CircleCheck className="size-5 text-ok" />}{text}</div>;
}
