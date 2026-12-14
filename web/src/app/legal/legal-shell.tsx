import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeft, FileText } from "lucide-react";

/** Marco común de las páginas legales (públicas, sin sesión). */
export function LegalShell({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-bg px-5 py-8 sm:px-8">
      <article className="mx-auto max-w-3xl rounded-[28px] bg-surface p-6 shadow-sm ring-1 ring-line sm:p-10">
        <Link href="/login" className="mb-6 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Volver al inicio de sesión</Link>
        <div className="mb-2 flex items-center gap-2 text-ink-2"><FileText className="size-5" /><span className="text-sm">MiTiendita</span></div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-ink-2">Última actualización: {updated}</p>
        <p role="note" className="mt-4 rounded-xl bg-[#ff9500]/10 px-4 py-3 text-sm text-[#a35d00]">
          Borrador para revisión legal. Los datos entre corchetes [ ] deben completarse antes de usar la plataforma con clientes reales.
        </p>
        <div className="legal mt-6 space-y-4 text-[15px] leading-relaxed text-ink">{children}</div>
      </article>
    </main>
  );
}
