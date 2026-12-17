import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { blocksText, inlineText, parseMarkdown, sections, type Block } from "@/lib/markdown";
import { HELP_TOPICS, helpTopic, type HelpTopic } from "@/lib/help-topics";

/**
 * Lee las páginas de ayuda de docs/ayuda/ (raíz del repo, fuera de web/). En Vercel se incluyen en la
 * función por outputFileTracingIncludes (next.config.ts). Si un archivo no está, la página lo dice.
 */
const DIRS = [path.join(process.cwd(), "..", "docs", "ayuda"), path.join(process.cwd(), "docs", "ayuda")];

async function readDoc(slug: string): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  for (const dir of DIRS) {
    try { return await readFile(path.join(dir, `${slug}.md`), "utf8"); } catch {}
  }
  return null;
}

export type HelpDoc = {
  topic: HelpTopic;
  title: string;
  intro: Block[];
  sections: { id: string; title: string; blocks: Block[] }[];
  /** Primer párrafo de "Para qué sirve" (o de la introducción): resumen para tarjetas y hojas. */
  summary: string;
};

export async function loadHelpDoc(slug: string): Promise<HelpDoc | null> {
  const topic = helpTopic(slug);
  if (!topic) return null;
  const md = await readDoc(slug);
  if (md === null) return null;
  const parsed = sections(parseMarkdown(md));
  const first = parsed.sections.find((s) => s.title === "Para qué sirve")?.blocks ?? parsed.intro;
  const p = first.find((b) => b.t === "p");
  return { topic, title: parsed.title ?? topic.title, intro: parsed.intro, sections: parsed.sections, summary: p && p.t === "p" ? inlineText(p.c) : "" };
}

export type HelpIndexEntry = {
  slug: string; title: string; summary: string; icon: HelpTopic["icon"]; color: HelpTopic["color"]; roles: HelpTopic["roles"]; kind: HelpTopic["kind"];
  /** Texto de cada sección, para el buscador (en el navegador). */
  sections: { id: string; title: string; text: string }[];
};

export async function loadHelpIndex(): Promise<HelpIndexEntry[]> {
  const docs = await Promise.all(HELP_TOPICS.map((t) => loadHelpDoc(t.slug)));
  return docs.filter((d): d is HelpDoc => !!d).map((d) => ({
    slug: d.topic.slug, title: d.title, summary: d.summary, icon: d.topic.icon, color: d.topic.color, roles: d.topic.roles, kind: d.topic.kind,
    sections: [{ id: "", title: d.title, text: blocksText(d.intro) }, ...d.sections.map((s) => ({ id: s.id, title: s.title, text: blocksText(s.blocks) }))],
  }));
}
