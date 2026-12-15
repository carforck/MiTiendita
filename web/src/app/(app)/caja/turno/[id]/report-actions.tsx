"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Printer, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";

export function ReportActions({ live }: { live: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="no-print flex gap-2">
      {live && (
        <Button variant="secondary" onClick={() => start(() => router.refresh())} pending={pending} pendingText="Actualizando…">
          <RefreshCw className="size-4" /> Actualizar
        </Button>
      )}
      <Button onClick={() => window.print()}><Printer className="size-4" /> Imprimir</Button>
    </div>
  );
}
