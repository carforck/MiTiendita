import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ClipboardList } from "lucide-react";
import { requirePage } from "@/server/auth";
import { can } from "@/domain/permissions";
import { getProduct, listCategories, productMovements } from "@/server/products";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { RecordActions } from "@/components/record-actions";
import { IconTile } from "@/components/icons";
import { formatDateTime } from "@/lib/format";
import { productImageUrl } from "@/lib/images";
import { ProductForm } from "../product-form";
import { AdjustButton } from "../adjust-button";
import { AliasField } from "../alias-field";

export const metadata = { title: "Editar producto" };

const TYPE: Record<string, { label: string; tone: "ok" | "danger" | "warn" | "accent" | "neutral" }> = {
  sale: { label: "Venta", tone: "neutral" }, sale_void: { label: "Anulación", tone: "warn" }, return: { label: "Devolución", tone: "warn" },
  purchase: { label: "Compra", tone: "ok" }, adjust_in: { label: "Ajuste +", tone: "accent" }, adjust_out: { label: "Ajuste −", tone: "danger" }, initial: { label: "Inicial", tone: "neutral" },
};
const REF: Record<string, string> = { sale: "venta", sale_return: "devolución", return: "devolución", purchase: "compra" };

export default async function ProductoPage({ params }: PageProps<"/productos/[id]">) {
  const user = await requirePage("product.manage");
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [product, categories, moves] = await Promise.all([getProduct(id), listCategories(), productMovements(id)]);
  if (!product) notFound();
  const cat = categories.find((c) => c.id === product.categoryId);
  const canAdjust = can(user.role, "stock.adjust");

  return (
    <div className="mx-auto max-w-6xl p-4 pb-16 md:p-8 md:pb-24 lg:pb-8">
      <Link href="/productos" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Productos</Link>
      <div className="mb-6 flex items-center gap-4">
        <IconTile name={product.icon ?? cat?.icon ?? "package"} color={cat?.color ?? "gray"} size="lg" image={productImageUrl(product.id, product.imageAt)} />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={product.name}
            subtitle={<>{product.code} · {cat?.name} {!product.active && <Badge>Inactivo</Badge>}</>}
            actions={<RecordActions entity="product" id={product.id} name={product.name} active={product.active} after="/productos" />}
          />
        </div>
      </div>
      <ProductForm
        product={{ id: product.id, code: product.code, name: product.name, categoryId: product.categoryId, icon: product.icon, price: product.price, cost: product.cost, taxRate: product.taxRate, minStock: product.minStock, active: product.active, stock: product.stock, imageUrl: productImageUrl(product.id, product.imageAt) }}
        categories={categories.filter((c) => c.active || c.id === product.categoryId).map(({ id, name, icon, color }) => ({ id, name, icon, color }))}
        canPrice={can(user.role, "product.price")} canAdjust={canAdjust}
      />
      <AliasField productId={product.id} initial={product.aliases} />

      <section className="mt-8" aria-labelledby="kardex-title">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="kardex-title" className="text-lg font-semibold">Kardex reciente</h2>
          <div className="flex items-center gap-2 text-sm">
            {canAdjust && <span className="inline-flex items-center gap-1 text-ink-2">Ajustar <AdjustButton productId={product.id} name={product.name} stock={product.stock} /></span>}
            <Link href="/inventario" className="text-accent">Ver todo</Link>
          </div>
        </div>
        <Card className="overflow-hidden">
          {moves.length === 0 ? <Empty icon={<ClipboardList className="size-8" />} title="Sin movimientos todavía" /> : (
            <ul className="divide-y divide-line">
              {moves.map(({ m, user: who }) => (
                <li key={m.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <Badge tone={TYPE[m.type].tone}>{TYPE[m.type].label}</Badge>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-ink-2">{who ?? "—"}{m.refType ? ` · ${REF[m.refType] ?? m.refType} #${m.refId}` : ""}{m.reason ? ` · ${m.reason}` : ""}</div>
                    <div className="text-xs text-ink-3">{formatDateTime(m.createdAt)}</div>
                  </div>
                  <div className="tabular shrink-0 text-right">
                    <div className={`font-semibold ${m.delta > 0 ? "text-ok" : "text-danger"}`}>{m.delta > 0 ? "+" : ""}{m.delta}</div>
                    <div className="text-xs text-ink-3">{m.before} → {m.after}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>
    </div>
  );
}
