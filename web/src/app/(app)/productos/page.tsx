import Link from "next/link";
import { Plus, Tags } from "lucide-react";
import { requirePage } from "@/server/auth";
import { can } from "@/domain/permissions";
import { stockLevel } from "@/domain/products";
import { listCategories, listProducts } from "@/server/products";
import { PageHeader } from "@/components/ui";
import { ProductList } from "./product-list";
import { productImageUrl } from "@/lib/images";

export const metadata = { title: "Productos" };

export default async function ProductosPage() {
  const user = await requirePage("product.manage");
  const [products, categories] = await Promise.all([listProducts(), listCategories()]);
  const active = products.filter((p) => p.active);
  const low = active.filter((p) => stockLevel(p.stock, p.minStock) !== "ok").length;
  return (
    <div className="mx-auto max-w-6xl p-4 pt-16 md:p-8">
      <PageHeader
        title="Productos"
        subtitle={`${active.length} activos · ${low} con stock bajo o agotado`}
        actions={<>
          <Link href="/productos/categorias" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface-2 px-4 text-sm font-medium hover:bg-line/40"><Tags className="size-4" /> Categorías</Link>
          <Link href="/productos/nuevo" className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-white hover:brightness-110"><Plus className="size-4" /> Nuevo producto</Link>
        </>}
      />
      <ProductList products={products.map(({ imageAt, ...p }) => ({ ...p, imageUrl: productImageUrl(p.id, imageAt) }))} categories={categories.map(({ id, name, icon, color }) => ({ id, name, icon, color }))} canAdjust={can(user.role, "stock.adjust")} />
    </div>
  );
}
