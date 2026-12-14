import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requirePage } from "@/server/auth";
import { can } from "@/domain/permissions";
import { listCategories } from "@/server/products";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../product-form";

export const metadata = { title: "Nuevo producto" };

export default async function NuevoProductoPage() {
  const user = await requirePage("product.manage");
  const categories = await listCategories();
  return (
    <div className="mx-auto max-w-6xl p-4 pt-16 md:p-8">
      <Link href="/productos" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Productos</Link>
      <PageHeader title="Nuevo producto" subtitle="Escanea el código de barras o escríbelo. El stock inicial queda en el kardex." />
      <ProductForm
        categories={categories.filter((c) => c.active).map(({ id, name, icon, color }) => ({ id, name, icon, color }))}
        canPrice={can(user.role, "product.price")} canAdjust={can(user.role, "stock.adjust")}
      />
    </div>
  );
}
