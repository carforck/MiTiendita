import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, ChevronLeft, ChevronRight, Info } from "lucide-react";
import { requirePage } from "@/server/auth";
import { loadHelpDoc } from "@/server/help";
import { HELP_TOPICS } from "@/lib/help-topics";
import { ROLE_LABEL, can } from "@/domain/permissions";
import { HelpTopicIcon } from "@/components/help";
import { MarkdownBlocks } from "@/components/markdown";

export async function generateMetadata({ params }: PageProps<"/ayuda/[modulo]">) {
  const t = HELP_TOPICS.find((x) => x.slug === (await params).modulo);
  return { title: t ? `Ayuda · ${t.title}` : "Ayuda" };
}

export default async function AyudaModuloPage({ params }: PageProps<"/ayuda/[modulo]">) {
  const user = await requirePage();
  const slug = (await params).modulo;
  const doc = await loadHelpDoc(slug);
  if (!doc) notFound();
  const { topic } = doc;
  const isMine = topic.roles.includes(user.role);
  const roleLabel = ROLE_LABEL[user.role];
  const canOpen = !!topic.href && (!topic.perm || can(user.role, topic.perm));
  const goLabel = topic.href === "/pos" ? "Vender" : topic.href === "/" ? "Inicio" : topic.title;
  const idx = HELP_TOPICS.findIndex((t) => t.slug === slug);
  const prev = HELP_TOPICS[idx - 1];
  const next = HELP_TOPICS[idx + 1];

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-8">
      <Link href="/ayuda" className="mb-3 inline-flex items-center gap-1 text-sm text-accent"><ChevronLeft className="size-4" /> Ayuda</Link>

      <header className="mb-5 flex items-start gap-3.5">
        <HelpTopicIcon name={topic.icon} color={topic.color} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight md:text-[28px]">{doc.title}</h1>
          {topic.kind === "modulo" && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {topic.roles.map((r) => (
                <span key={r} className={r === user.role ? "rounded-full bg-accent-soft px-2 py-0.5 text-[12px] font-medium text-accent" : "rounded-full bg-black/[0.05] px-2 py-0.5 text-[12px] font-medium text-ink-2"}>{ROLE_LABEL[r]}</span>
              ))}
            </div>
          )}
        </div>
        {canOpen && (
          <Link href={topic.href!} className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-medium text-accent shadow-sm hover:border-accent sm:inline-flex">
            Ir a {goLabel} <ArrowUpRight className="size-4" />
          </Link>
        )}
      </header>

      {topic.kind === "modulo" && !isMine && (
        <p className="mb-5 flex gap-2.5 rounded-2xl bg-black/[0.04] px-4 py-3 text-sm text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Esta pantalla es de {topic.roles.map((r) => ROLE_LABEL[r]).join(" y ")}. Como {roleLabel.toLowerCase()} puedes leer cómo funciona, aunque no la tengas en tu menú.</span>
        </p>
      )}

      {/* Índice de secciones: fila deslizable en el celular, columna fija en pantallas grandes */}
      {doc.sections.length > 1 && (
        <nav aria-label="En esta página" data-no-swipe className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
          <ul className="flex w-max gap-1.5">
            {doc.sections.map((s) => (
              <li key={s.id}><a href={`#${s.id}`} className="block whitespace-nowrap rounded-full border border-line bg-surface px-3 py-1.5 text-[13px] font-medium text-ink-2 hover:text-ink">{s.title}</a></li>
            ))}
          </ul>
        </nav>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_13rem] lg:gap-8">
        <article className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface px-5 py-6 text-[16px] leading-relaxed shadow-card md:px-8 md:py-8">
          {doc.intro.length > 0 && <div className="mb-6 text-ink-2"><MarkdownBlocks blocks={doc.intro} highlight={roleLabel} /></div>}
          {doc.sections.map((s) => (
            <section key={s.id} aria-labelledby={s.id} className="mt-9 first:mt-0">
              <h2 id={s.id} className="scroll-mt-24 border-b border-line pb-2 text-[20px] font-semibold tracking-tight">{s.title}</h2>
              <div className="mt-3"><MarkdownBlocks blocks={s.blocks} highlight={roleLabel} /></div>
            </section>
          ))}
        </article>
        {doc.sections.length > 1 && (
          <aside className="hidden lg:block">
            <nav aria-label="Secciones" className="sticky top-8">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-2">En esta página</div>
              <ul className="space-y-0.5 border-l border-line">
                {doc.sections.map((s) => (
                  <li key={s.id}><a href={`#${s.id}`} className="-ml-px block border-l border-transparent py-1 pl-3 text-[13px] text-ink-2 hover:border-accent hover:text-ink">{s.title}</a></li>
                ))}
              </ul>
              {canOpen && (
                <Link href={topic.href!} className="mt-5 inline-flex items-center gap-1 text-[13px] font-medium text-accent">Abrir {goLabel} <ArrowUpRight className="size-3.5" /></Link>
              )}
            </nav>
          </aside>
        )}
      </div>

      {canOpen && (
        <Link href={topic.href!} className="mt-4 flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-accent font-medium text-white sm:hidden">
          Ir a {goLabel} <ArrowUpRight className="size-4" />
        </Link>
      )}

      <nav aria-label="Más temas de ayuda" className="mt-6 grid grid-cols-2 gap-3">
        {prev ? (
          <Link href={`/ayuda/${prev.slug}`} className="flex min-w-0 items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-3 text-sm hover:border-accent/40">
            <ChevronLeft className="size-4 shrink-0 text-ink-3" /><span className="min-w-0"><span className="block text-[11px] text-ink-2">Anterior</span><span className="block truncate font-medium">{prev.title}</span></span>
          </Link>
        ) : <span />}
        {next ? (
          <Link href={`/ayuda/${next.slug}`} className="flex min-w-0 items-center justify-end gap-2 rounded-2xl border border-line bg-surface px-3 py-3 text-right text-sm hover:border-accent/40">
            <span className="min-w-0"><span className="block text-[11px] text-ink-2">Siguiente</span><span className="block truncate font-medium">{next.title}</span></span><ChevronRight className="size-4 shrink-0 text-ink-3" />
          </Link>
        ) : <span />}
      </nav>
    </div>
  );
}
