import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requirePage } from "@/server/auth";
import { listSuppliers, purchasableProducts } from "@/server/purchases";
import { PageHeader } from "@/components/ui";
import { PurchaseForm } from "./purchase-form";

export const metadata = { title: "Nueva compra" };

export default async function NuevaCompraPage() {
  await requirePage("purchase.manage");
  const [suppliers, products] = await Promise.all([listSuppliers().then((r) => r.filter((s) => s.active)), purchasableProducts()]);
  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <Link href="/compras" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Compras</Link>
      <PageHeader title="Nueva compra" subtitle="Registra la factura o remisión del proveedor. El stock sube y el costo pasa a ser el de esta compra." />
      <PurchaseForm
        suppliers={suppliers.map((s) => ({ id: s.id, name: s.name, company: s.company, phone: s.phone, email: s.email }))}
        products={products}
      />
    </div>
  );
}
