"use client";
import { useState, useTransition } from "react";
import { Button, Input, Label } from "@/components/ui";
import { normalizeSupplier, SUPPLIER_ERROR_MSG } from "@/domain/purchases";
import { createSupplierAction, updateSupplierAction } from "./actions";
import { Sheet } from "@/components/sheet";
import { toast } from "@/components/toast";

export interface SupplierRow { id: number; name: string; company: string | null; phone: string | null; email: string | null }

/** Crear o editar un proveedor. Valida en el cliente con la misma regla del servidor. */
export function SupplierDialog({ supplier, onClose, onSaved }: { supplier?: SupplierRow; onClose: () => void; onSaved: (s: SupplierRow) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const p = supplier ? `sup-${supplier.id}` : "sup-new";
  return (
    <Sheet title={supplier ? "Editar proveedor" : "Nuevo proveedor"} subtitle="Solo el nombre es obligatorio." onClose={onClose}>
      <form
        noValidate
        className="space-y-3"
        // onSubmit (no `action`): así React no vacía el formulario cuando el servidor rechaza los datos
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(async () => {
            const input = { name: String(fd.get("name") ?? ""), company: String(fd.get("company") ?? ""), phone: String(fd.get("phone") ?? ""), email: String(fd.get("email") ?? "") };
            const local = normalizeSupplier(input);
            if (!local.ok) return setError(SUPPLIER_ERROR_MSG[local.error]);
            setError(null);
            const r = await toast.promise(supplier ? updateSupplierAction(supplier.id, input) : createSupplierAction(input), {
              loading: supplier ? "Guardando proveedor…" : "Creando proveedor…",
              success: { message: supplier ? "Proveedor actualizado" : "Proveedor creado", detail: local.value.name },
              error: () => null, // se explica en el formulario
            });
            if (!r.ok) return setError(r.message);
            onSaved({ id: supplier?.id ?? (r.data as { id: number }).id, ...local.value });
          });
        }}
      >
        <div><Label htmlFor={`${p}-name`}>Nombre</Label><Input id={`${p}-name`} name="name" required maxLength={80} defaultValue={supplier?.name} placeholder="Ej. Lácteos del Valle" autoFocus /></div>
        <div><Label htmlFor={`${p}-company`}>Empresa <span className="font-normal text-ink-3">(opcional)</span></Label><Input id={`${p}-company`} name="company" maxLength={80} defaultValue={supplier?.company ?? ""} placeholder="Razón social" /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor={`${p}-phone`}>Teléfono <span className="font-normal text-ink-3">(opcional)</span></Label><Input id={`${p}-phone`} name="phone" type="tel" inputMode="tel" maxLength={20} defaultValue={supplier?.phone ?? ""} placeholder="300 123 4567" /></div>
          <div><Label htmlFor={`${p}-email`}>Correo <span className="font-normal text-ink-3">(opcional)</span></Label><Input id={`${p}-email`} name="email" type="email" maxLength={120} defaultValue={supplier?.email ?? ""} placeholder="pedidos@proveedor.co" /></div>
        </div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <Button size="lg" className="w-full" pending={pending} pendingText={supplier ? "Guardando…" : "Creando…"}>{supplier ? "Guardar cambios" : "Crear proveedor"}</Button>
      </form>
    </Sheet>
  );
}
