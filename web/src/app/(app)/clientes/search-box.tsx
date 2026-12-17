"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Search, X } from "lucide-react";

/** Búsqueda en vivo: actualiza `?q=` (con espera corta) y el servidor filtra. */
export function SearchBox({ initial }: { initial: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [pending, start] = useTransition();
  // Último término enviado: no navega si no cambió (ni al montar, ni con el doble efecto de StrictMode en desarrollo)
  const sent = useRef(initial.trim());

  useEffect(() => {
    if (q.trim() === sent.current) return;
    const t = setTimeout(() => {
      const term = q.trim();
      sent.current = term;
      start(() => router.replace(term ? `/clientes?q=${encodeURIComponent(term)}` : "/clientes", { scroll: false }));
    }, 250);
    return () => clearTimeout(t);
  }, [q, router]);

  return (
    <div role="search" className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente por nombre, documento o celular"
        placeholder="Buscar por nombre, documento o celular" autoComplete="off" enterKeyHint="search"
        className="h-11 w-full rounded-xl border border-line bg-surface pl-9 pr-10 text-[15px] text-ink shadow-card outline-none transition placeholder:text-ink-3 focus:border-accent focus:ring-4 focus:ring-accent-soft [&::-webkit-search-cancel-button]:hidden"
      />
      {pending ? <LoaderCircle className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-ink-3" aria-label="Buscando" />
        : q && <button type="button" onClick={() => setQ("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full bg-ink-3/40 p-0.5 text-white hover:bg-ink-3" aria-label="Limpiar búsqueda"><X className="size-3.5" /></button>}
    </div>
  );
}
