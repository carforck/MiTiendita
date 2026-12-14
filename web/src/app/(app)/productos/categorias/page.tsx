import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requirePage } from "@/server/auth";
import { listCategories } from "@/server/products";
import { PageHeader } from "@/components/ui";
import { CategoryManager } from "./category-manager";

export const metadata = { title: "Categorías" };

export default async function CategoriasPage() {
  await requirePage("product.manage");
  const categories = await listCategories();
  return (
    <div className="mx-auto max-w-4xl p-4 pt-16 md:p-8">
      <Link href="/productos" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Productos</Link>
      <PageHeader title="Categorías" subtitle="Cada producto toma el ícono y el color de su categoría si no tiene uno propio." />
      <CategoryManager categories={categories} />
    </div>
  );
}
