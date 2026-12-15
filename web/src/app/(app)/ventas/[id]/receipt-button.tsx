"use client";
import { useState } from "react";
import { ReceiptText } from "lucide-react";
import { Button } from "@/components/ui";
import { ReceiptDialog, type ReceiptCustomer, type ReceiptData } from "@/components/receipt";

/** Ver, imprimir o reenviar por WhatsApp la factura de una venta ya registrada. */
export function ReceiptButton({ receipt, customer, waDirect }: { receipt: ReceiptData; customer: ReceiptCustomer; waDirect: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}><ReceiptText className="size-4" /> Factura</Button>
      {open && <ReceiptDialog r={receipt} customer={customer} waDirect={waDirect} title={`Factura #${receipt.saleId}`} closeLabel="Cerrar" onClose={() => setOpen(false)} />}
    </>
  );
}
