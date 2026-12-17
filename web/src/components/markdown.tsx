import Link from "next/link";
import clsx from "clsx";
import { Lightbulb } from "lucide-react";
import { fold, inlineText, type Block, type Inline } from "@/lib/markdown";

/** Dibuja el árbol de lib/markdown con estilo de lectura cómoda. Nada de HTML crudo. */
export function MarkdownBlocks({ blocks, highlight }: { blocks: Block[]; highlight?: string }) {
  return <>{blocks.map((b, i) => <BlockView key={i} b={b} highlight={highlight} />)}</>;
}

function BlockView({ b, highlight }: { b: Block; highlight?: string }) {
  switch (b.t) {
    case "h1": return null;
    case "h2": return <h2 id={b.id} className="mt-8 scroll-mt-24 text-xl font-semibold tracking-tight first:mt-0">{b.text}</h2>;
    case "h3": return <h3 id={b.id} className="mt-6 scroll-mt-24 text-[17px] font-semibold first:mt-0">{b.text}</h3>;
    case "p": return <p className="mt-3 first:mt-0"><InlineView c={b.c} /></p>;
    case "ul":
      return (
        <ul className="mt-3 list-disc space-y-1.5 pl-5 marker:text-ink-3 first:mt-0">
          {b.items.map((it, i) => <li key={i} className="pl-0.5"><InlineView c={it.c} />{it.children.length > 0 && <div className="[&>*]:mt-2"><MarkdownBlocks blocks={it.children} highlight={highlight} /></div>}</li>)}
        </ul>
      );
    case "ol":
      return (
        <ol start={b.start} className="mt-3 space-y-2.5 first:mt-0">
          {b.items.map((it, i) => (
            <li key={i} className="flex gap-3">
              <span aria-hidden className="tabular mt-px grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[12px] font-semibold text-accent">{b.start + i}</span>
              <div className="min-w-0 flex-1"><InlineView c={it.c} />{it.children.length > 0 && <div className="[&>*]:mt-2"><MarkdownBlocks blocks={it.children} highlight={highlight} /></div>}</div>
            </li>
          ))}
        </ol>
      );
    case "quote":
      return (
        <aside className="mt-4 flex gap-3 rounded-2xl bg-[#ffcc00]/12 px-4 py-3 text-[15px] first:mt-0">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-[#a05a00]" aria-hidden />
          <div className="min-w-0 flex-1 [&>*:first-child]:mt-0"><MarkdownBlocks blocks={b.blocks} highlight={highlight} /></div>
        </aside>
      );
    case "table": {
      const mine = (row: Inline[][]) => !!highlight && fold(inlineText(row[0] ?? [])).includes(fold(highlight));
      return (
        <div className="mt-3 overflow-hidden rounded-2xl border border-line first:mt-0">
          {/* En el celular cada fila es una tarjeta; desde sm, tabla */}
          <table className="w-full border-collapse text-left text-[15px]">
            <thead className="hidden bg-surface-2 text-[13px] text-ink-2 sm:table-header-group">
              <tr>{b.head.map((h, i) => <th key={i} scope="col" className="px-4 py-2 font-medium"><InlineView c={h} /></th>)}</tr>
            </thead>
            <tbody>
              {b.rows.map((row, r) => (
                <tr key={r} className={clsx("block border-t border-line first:border-t-0 sm:table-row sm:first:border-t", mine(row) && "bg-accent-soft/60")} data-mine={mine(row) || undefined}>
                  {row.map((cell, c) => (
                    <td key={c} className={clsx("block px-4 align-top sm:table-cell sm:py-2.5", c === 0 ? "pt-3 font-semibold sm:font-medium" : "pb-3 pt-1 text-ink-2 sm:text-ink")}>
                      <InlineView c={cell} />
                      {c === 0 && mine(row) && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle text-[11px] font-semibold text-white">Tu rol</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
}

export function InlineView({ c }: { c: Inline[] }) {
  return (
    <>
      {c.map((n, i) => {
        switch (n.t) {
          case "text": return <span key={i}>{n.v}</span>;
          case "b": return <strong key={i} className="font-semibold text-ink"><InlineView c={n.c} /></strong>;
          case "i": return <em key={i}><InlineView c={n.c} /></em>;
          case "code": return <kbd key={i} className="kbd !text-[12px]">{n.v}</kbd>;
          case "a":
            return n.href.startsWith("https://")
              ? <a key={i} href={n.href} target="_blank" rel="noopener noreferrer" className="text-accent underline-offset-2 hover:underline"><InlineView c={n.c} /></a>
              : <Link key={i} href={n.href} className="text-accent underline-offset-2 hover:underline"><InlineView c={n.c} /></Link>;
        }
      })}
    </>
  );
}
