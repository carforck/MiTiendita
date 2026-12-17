"use client";
import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ChevronRight, Search, X } from "lucide-react";
import { HelpTopicIcon } from "@/components/help";
import { fold } from "@/lib/markdown";
import { ROLE_LABEL, type Role } from "@/domain/permissions";
import type { HelpIndexEntry } from "@/server/help";

type Hit = { entry: HelpIndexEntry; section: { id: string; title: string } | null; snippet: string };

/** Busca todas las palabras (sin importar tildes) en el título y en cada sección. */
function search(entries: HelpIndexEntry[], q: string): Hit[] {
  const words = fold(q).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const hits: { hit: Hit; score: number }[] = [];
  for (const entry of entries) {
    const all = fold(`${entry.title} ${entry.sections.map((s) => `${s.title} ${s.text}`).join(" ")}`);
    if (!words.every((w) => all.includes(w))) continue;
    // La sección con más palabras encontradas da el enlace y el fragmento
    let best: { s: HelpIndexEntry["sections"][number]; n: number } | null = null;
    for (const s of entry.sections) {
      const t = fold(`${s.title} ${s.text}`);
      const n = words.filter((w) => t.includes(w)).length;
      if (n && (!best || n > best.n)) best = { s, n };
    }
    const inTitle = words.filter((w) => fold(entry.title).includes(w)).length;
    hits.push({
      hit: { entry, section: best && best.s.id ? { id: best.s.id, title: best.s.title } : null, snippet: best ? snippetOf(best.s.text, words) : entry.summary },
      score: inTitle * 10 + (best?.n ?? 0),
    });
  }
  return hits.sort((a, b) => b.score - a.score).map((h) => h.hit);
}

function snippetOf(text: string, words: string[]): string {
  const f = fold(text);
  const at = Math.min(...words.map((w) => f.indexOf(w)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return text.slice(0, 140);
  const start = Math.max(0, f.lastIndexOf(" ", Math.max(0, at - 50)));
  const out = text.slice(start, start + 150).trim();
  return `${start > 0 ? "… " : ""}${out}${start + 150 < text.length ? " …" : ""}`;
}

export function HelpIndex({ entries, role }: { entries: HelpIndexEntry[]; role: Role }) {
  const [q, setQ] = useState("");
  const query = useDeferredValue(q);
  const hits = useMemo(() => search(entries, query), [entries, query]);
  const guides = entries.filter((e) => e.kind === "guia");
  const modules = entries.filter((e) => e.kind === "modulo");
  const mine = modules.filter((e) => e.roles.includes(role));
  const others = modules.filter((e) => !e.roles.includes(role));
  const searching = fold(query).trim().length > 1;

  return (
    <>
      <div className="relative mb-6">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar: fiado, cerrar caja, PIN, QR…"
          aria-label="Buscar en la ayuda" enterKeyHint="search" autoComplete="off"
          className="h-12 w-full rounded-2xl border border-line bg-surface pl-11 pr-11 text-[16px] shadow-card outline-none transition placeholder:text-ink-3 focus:border-accent focus:ring-4 focus:ring-accent-soft [&::-webkit-search-cancel-button]:hidden"
        />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label="Limpiar búsqueda" className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-black/[0.06] text-ink-2">
            <X className="size-4" />
          </button>
        )}
      </div>

      {searching ? (
        <section aria-live="polite" aria-label="Resultados">
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">{hits.length ? `${hits.length} ${hits.length === 1 ? "resultado" : "resultados"}` : "Sin resultados"}</h2>
          {hits.length === 0 ? (
            <p className="rounded-[var(--radius-card)] border border-line bg-surface px-4 py-6 text-center text-sm text-ink-2">No encontramos «{query.trim()}». Prueba con otra palabra, por ejemplo «caja», «abono» o «precio».</p>
          ) : (
            <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
              {hits.map(({ entry, section, snippet }) => (
                <li key={entry.slug} className="border-b border-line last:border-0">
                  <Link href={`/ayuda/${entry.slug}${section ? `#${section.id}` : ""}`} className="flex items-start gap-3 px-4 py-3 transition hover:bg-surface-2 active:bg-surface-2">
                    <HelpTopicIcon name={entry.icon} color={entry.color} size="sm" className="mt-0.5" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">{entry.title}{section && <span className="font-normal text-ink-2"> · {section.title}</span>}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[13px] text-ink-2">{snippet}</span>
                    </span>
                    {entry.roles.includes(role) && <MineBadge />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <div className="space-y-7">
          <section aria-labelledby="ay-empieza">
            <h2 id="ay-empieza" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Empieza aquí</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {guides.map((e) => <TopicCard key={e.slug} entry={e} role={role} big />)}
            </div>
          </section>
          <section aria-labelledby="ay-mios">
            <h2 id="ay-mios" className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Para ti · {ROLE_LABEL[role]}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {mine.map((e) => <TopicCard key={e.slug} entry={e} role={role} />)}
            </div>
          </section>
          {others.length > 0 && (
            <section aria-labelledby="ay-otros">
              <h2 id="ay-otros" className="px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-2">Otros módulos</h2>
              <p className="mb-2 px-1 text-[13px] text-ink-2">Son de otros roles. Puedes leerlos para saber cómo trabaja el resto del equipo.</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {others.map((e) => <TopicCard key={e.slug} entry={e} role={role} />)}
              </div>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function MineBadge() {
  return <span className="shrink-0 self-center rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">Tu rol</span>;
}

function TopicCard({ entry, role, big }: { entry: HelpIndexEntry; role: Role; big?: boolean }) {
  return (
    <Link href={`/ayuda/${entry.slug}`}
      className={clsx("group flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card transition hover:border-accent/40 active:scale-[0.99]", big && "sm:p-5")}>
      <HelpTopicIcon name={entry.icon} color={entry.color} size={big ? "lg" : "md"} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[15px] font-semibold">{entry.title}</span>
        <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-ink-2">{entry.summary}</span>
        {entry.kind === "modulo" && (
          <span className="mt-2 flex flex-wrap gap-1">
            {entry.roles.map((r) => (
              <span key={r} className={clsx("rounded-full px-2 py-0.5 text-[11px] font-medium", r === role ? "bg-accent-soft text-accent" : "bg-black/[0.05] text-ink-2")}>{ROLE_LABEL[r]}</span>
            ))}
          </span>
        )}
      </span>
      <ChevronRight className="mt-1 size-4 shrink-0 text-ink-3 transition group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
