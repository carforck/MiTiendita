"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ChevronRight, PackageSearch, ScanBarcode, Search } from "lucide-react";
import { Badge, Card, Empty, Input } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { formatMoney } from "@/domain/money";
import { marginPct, matchesQuery, sameCode, stockLevel } from "@/domain/products";
import { AdjustButton } from "./adjust-button";

export interface ListProduct {
  id: number; code: string; name: string; icon: string | null; categoryId: number;
  price: number; cost: number; taxRate: number; stock: number; minStock: number; active: boolean;
  imageUrl: string | null;
}
export interface ListCategory { id: number; name: string; icon: string; color: string }

type StockFilter = "all" | "low" | "inactive";

export function ProductList({ products, categories, canAdjust }: { products: ListProduct[]; categories: ListCategory[]; canAdjust: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<number | null>(null);
  const [filter, setFilter] = useState<StockFilter>("all");
  const catById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = products.filter((p) =>
    (cat === null || p.categoryId === cat) &&
    (filter === "all" || (filter === "low" ? p.active && stockLevel(p.stock, p.minStock) !== "ok" : !p.active)) &&
    matchesQuery(p, query),
  );
  const lowCount = products.filter((p) => p.active && stockLevel(p.stock, p.minStock) !== "ok").length;
  const inactiveCount = products.filter((p) => !p.active).length;
  const look = (p: ListProduct) => {
    const c = catById.get(p.categoryId);
    return { name: p.icon ?? c?.icon ?? "package", color: c?.color ?? "gray", image: p.imageUrl };
  };

  // Lector de barras: si el código coincide exacto, abre el producto
  const onEnter = () => {
    const exact = products.find((p) => sameCode(p.code, query));
    if (exact) router.push(`/productos/${exact.id}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
          <Input
            value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter()}
            placeholder="Buscar por nombre o código" aria-label="Buscar producto por nombre o código" className="h-11 pl-9 pr-10 text-[15px]" type="search"
          />
          <ScanBarcode className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        </div>
        <div role="radiogroup" aria-label="Filtrar por estado" className="inline-grid shrink-0 grid-cols-3 rounded-xl bg-black/[0.05] p-1 text-[13px]">
          {([["all", "Todos", products.length], ["low", "Stock bajo", lowCount], ["inactive", "Inactivos", inactiveCount]] as const).map(([k, label, n]) => (
            <button key={k} type="button" role="radio" aria-checked={filter === k} onClick={() => setFilter(k)}
              className={clsx("h-9 rounded-[9px] px-3 font-medium transition", filter === k ? "bg-surface shadow-sm" : "text-ink-2 hover:text-ink")}>
              {label} <span className={clsx("tabular", k === "low" && n > 0 ? "text-warn" : "text-ink-3")}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label="Filtrar por categoría">
        <Chip active={cat === null} onClick={() => setCat(null)}><IconTile name="package" color="gray" size="sm" solid={cat === null} className="!size-6 !rounded-full" /> Todas</Chip>
        {categories.map((c) => (
          <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
            <IconTile name={c.icon} color={c.color} size="sm" solid={cat === c.id} className="!size-6 !rounded-full" /> {c.name}
          </Chip>
        ))}
      </div>

      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <Empty icon={<PackageSearch className="size-8" />} title="Sin productos">{query ? `Nada coincide con “${query}”.` : "Prueba otro filtro."}</Empty>
        ) : (
          <>
            {/* Escritorio: tabla */}
            <table className="tabular hidden w-full text-sm lg:table">
              <thead className="text-left text-xs text-ink-2"><tr className="border-b border-line">
                <th className="px-5 py-3 font-medium">Producto</th><th className="px-3 py-3 font-medium">Código</th>
                <th className="px-3 py-3 text-right font-medium">Precio</th><th className="px-3 py-3 text-right font-medium">Costo</th>
                <th className="px-3 py-3 text-right font-medium">Margen</th><th className="px-3 py-3 text-right font-medium">IVA</th>
                <th className="px-3 py-3 text-right font-medium">Stock</th><th className="w-24 px-4 py-3"><span className="sr-only">Acciones</span></th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {filtered.map((p) => {
                  const m = marginPct(p.price, p.cost);
                  return (
                    <tr key={p.id} className={clsx("group hover:bg-surface-2", !p.active && "text-ink-2")}>
                      <td className="px-5 py-2.5">
                        <Link href={`/productos/${p.id}`} className="flex items-center gap-3">
                          <IconTile {...look(p)} className={clsx(!p.active && "opacity-40 grayscale")} />
                          <div className="min-w-0">
                            <div className={clsx("font-medium group-hover:text-accent", !p.active && "text-ink-2")}>{p.name}</div>
                            <div className="text-xs text-ink-2">{catById.get(p.categoryId)?.name}{!p.active && " · Inactivo"}</div>
                          </div>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-ink-2">{p.code}</td>
                      <td className="px-3 py-2.5 text-right font-medium">{p.price ? formatMoney(p.price) : <Badge tone="warn">Sin precio</Badge>}</td>
                      <td className="px-3 py-2.5 text-right text-ink-2">{formatMoney(p.cost)}</td>
                      <td className={clsx("whitespace-nowrap px-3 py-2.5 text-right", m !== null && m < 0 ? "text-danger" : "text-ink-2")}>{m === null ? "—" : `${Math.round(m)} %`}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right text-ink-2">{p.taxRate ? `${p.taxRate} %` : "—"}</td>
                      <td className="px-3 py-2.5 text-right"><StockBadge p={p} /></td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-0.5">
                          {canAdjust && <AdjustButton productId={p.id} name={p.name} stock={p.stock} />}
                          <Link href={`/productos/${p.id}`} className="rounded-lg p-1.5 text-ink-2 hover:bg-line/50 hover:text-ink" aria-label={`Editar ${p.name}`}><ChevronRight className="size-4" /></Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Móvil: lista */}
            <ul className="divide-y divide-line lg:hidden">
              {filtered.map((p) => (
                <li key={p.id} className="flex items-center gap-1 pr-2">
                  <Link href={`/productos/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4" aria-label={`Editar ${p.name}`}>
                    <IconTile {...look(p)} className={clsx(!p.active && "opacity-40 grayscale")} />
                    <div className="min-w-0 flex-1">
                      <div className={clsx("truncate text-[15px] font-medium", !p.active && "text-ink-2")}>{p.name}</div>
                      <div className="truncate text-xs text-ink-2">{p.code} · {catById.get(p.categoryId)?.name}{!p.active && " · Inactivo"}</div>
                    </div>
                    <div className="tabular shrink-0 text-right">
                      <div className="text-[15px] font-semibold">{p.price ? formatMoney(p.price) : "—"}</div>
                      <div className="text-xs"><StockBadge p={p} compact /></div>
                    </div>
                  </Link>
                  {canAdjust && <AdjustButton productId={p.id} name={p.name} stock={p.stock} />}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

function StockBadge({ p, compact }: { p: ListProduct; compact?: boolean }) {
  const lvl = stockLevel(p.stock, p.minStock);
  if (lvl === "out") return <Badge tone="danger">{compact ? "Agotado" : "0"}</Badge>;
  if (lvl === "low") return <Badge tone="warn">{compact ? `Quedan ${p.stock}` : p.stock}</Badge>;
  return <span className="text-ink-2">{compact ? `Stock ${p.stock}` : p.stock}</span>;
}

function Chip({ active, ...p }: React.ComponentProps<"button"> & { active: boolean }) {
  return (
    <button type="button" aria-pressed={active}
      className={clsx("flex h-9 shrink-0 items-center gap-2 rounded-full border pl-1.5 pr-3.5 text-[13px] font-medium transition", active ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:border-ink-3")}
      {...p} />
  );
}
