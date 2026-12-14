import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requirePage } from "@/server/auth";
import { listSuppliers } from "@/server/purchases";
import { formatDateTime } from "@/lib/format";
import { SuppliersClient } from "./suppliers-client";

export const metadata = { title: "Proveedores" };

export default async function ProveedoresPage() {
  await requirePage("purchase.manage");
  const rows = await listSuppliers();
  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <Link href="/compras" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Compras</Link>
      <SuppliersClient rows={rows.map((r) => ({ ...r, purchases: Number(r.purchases), lastPurchase: r.lastPurchase ? formatDateTime(r.lastPurchase) : null }))} />
    </div>
  );
}
