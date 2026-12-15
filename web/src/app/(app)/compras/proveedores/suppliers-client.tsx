"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mail, Pencil, Phone, Plus, Truck } from "lucide-react";
import { Button, Card, Empty, PageHeader } from "@/components/ui";
import { IconTile } from "@/components/icons";
import { SupplierDialog, type SupplierRow } from "../supplier-form";
import { RecordActions } from "@/components/record-actions";
import { Badge } from "@/components/ui";

type Row = SupplierRow & { active: boolean; purchases: number; lastPurchase: string | null };

export function SuppliersClient({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<SupplierRow | "new" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = () => setEditing(null);

  return (
    <>
      <PageHeader
        title="Proveedores"
        subtitle={`${rows.length} proveedor${rows.length === 1 ? "" : "es"}`}
        actions={<Button onClick={() => setEditing("new")}><Plus className="size-4" /> Nuevo proveedor</Button>}
      />
      {notice && <p role="status" className="mb-3 text-sm text-ok">{notice}</p>}
      <Card>
        {rows.length === 0 ? <Empty icon={<Truck className="size-8" />} title="Aún no hay proveedores" /> : (
          <ul className="divide-y divide-line">
            {rows.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 md:flex-nowrap md:px-5">
                <IconTile name="package" color="green" className={s.active ? "" : "opacity-40 grayscale"} />
                <div className="min-w-0 flex-1 basis-44">
                  <div className="flex items-center gap-2"><span className="truncate text-sm font-medium">{s.name}{s.company && <span className="font-normal text-ink-2"> · {s.company}</span>}</span>{!s.active && <Badge>Inactivo</Badge>}</div>
                  <div className="flex flex-wrap gap-x-3 text-xs text-ink-2">
                    {s.phone && <a href={`tel:${s.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1 hover:text-accent"><Phone className="size-3" />{s.phone}</a>}
                    {s.email && <a href={`mailto:${s.email}`} className="inline-flex items-center gap-1 hover:text-accent"><Mail className="size-3" />{s.email}</a>}
                    {!s.phone && !s.email && <span className="text-ink-3">Sin datos de contacto</span>}
                  </div>
                </div>
                <div className="hidden text-right text-xs text-ink-2 sm:block">
                  <div className="tabular">{s.purchases} compra{s.purchases === 1 ? "" : "s"}</div>
                  {s.lastPurchase && <div className="text-ink-3">Última: {s.lastPurchase}</div>}
                </div>
                <div className="ml-auto flex items-center gap-3">
                <button type="button" onClick={() => setEditing(s)} className="grid size-9 place-items-center rounded-lg text-ink-2 hover:bg-line/50 hover:text-ink" aria-label={`Editar ${s.name}`}><Pencil className="size-4" /></button>
                <RecordActions entity="supplier" id={s.id} name={s.name} active={s.active} compact />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && (
        <SupplierDialog
          supplier={editing === "new" ? undefined : editing}
          onClose={close}
          onSaved={(s) => { setNotice(editing === "new" ? `Proveedor ${s.name} creado.` : `Proveedor ${s.name} actualizado.`); close(); router.refresh(); }}
        />
      )}
    </>
  );
}
