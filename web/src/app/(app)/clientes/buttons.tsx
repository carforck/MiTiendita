"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, UserPlus } from "lucide-react";
import { Button } from "@/components/ui";
import { CustomerSheet, type CustomerFormValue } from "./customer-sheet";

/** "Nuevo cliente" del listado: al crear, abre la ficha. */
export function NewCustomerButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button onClick={() => setOpen(true)}><UserPlus className="size-4" /> Nuevo cliente</Button>
      {open && <CustomerSheet onClose={() => setOpen(false)} onSaved={(c) => { setOpen(false); router.push(`/clientes/${c.id}`); }} />}
    </>
  );
}

/** "Editar" de la ficha: la Server Action revalida y la ficha se actualiza sola. */
export function EditCustomerButton({ customer }: { customer: CustomerFormValue }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className="max-sm:size-10 max-sm:px-0" onClick={() => setOpen(true)} aria-label={`Editar a ${customer.name}`}><Pencil className="size-4" aria-hidden /><span className="max-sm:sr-only">Editar</span></Button>
      {open && <CustomerSheet customer={customer} onClose={() => setOpen(false)} onSaved={() => setOpen(false)} />}
    </>
  );
}
