"use client";
/**
 * Alta rápida de cliente para el POS.
 *
 * Uso (en un client component del POS):
 *   import { CustomerQuickCreate } from "@/app/(app)/clientes/quick-create";
 *   <CustomerQuickCreate onCreated={(c) => setCustomer(c)} />
 *
 * - Muestra un botón compacto "Nuevo cliente" que abre una hoja (abajo en móvil, centrada en escritorio).
 * - Valida con `@/domain/customers` y llama a `createCustomerAction` (permiso `sale.create`, auditoría
 *   `create`/`client` en la misma transacción). Documento duplicado → error en el campo, la hoja sigue abierta.
 * - Al crear, cierra la hoja y llama `onCreated({ id, name, docId })`. El checkout ya acepta `customerId`.
 * - `label` y `className` son opcionales para adaptar el botón al lugar donde se monte.
 */
import { useState } from "react";
import clsx from "clsx";
import { UserPlus } from "lucide-react";
import { CustomerSheet, type CustomerRef } from "./customer-sheet";

export type { CustomerRef };

export function CustomerQuickCreate({ onCreated, label = "Nuevo cliente", className }: {
  onCreated: (c: CustomerRef) => void;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className={clsx("inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-medium text-accent transition hover:bg-accent-soft active:scale-[0.98]", className)}
      >
        <UserPlus className="size-4" aria-hidden /> {label}
      </button>
      {open && <CustomerSheet compact onClose={() => setOpen(false)} onSaved={(c) => { setOpen(false); onCreated(c); }} />}
    </>
  );
}
