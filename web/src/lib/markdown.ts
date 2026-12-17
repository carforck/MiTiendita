/**
 * Markdown mínimo para la Ayuda (docs/ayuda/*.md). Convierte el texto en un árbol de datos que se dibuja
 * con React: nunca se inserta HTML del contenido. Soporta lo que usan las páginas de ayuda:
 * # y ## y ### títulos, párrafos, listas (- y 1., con un nivel anidado), > notas, tablas con |,
 * **negrita**, *cursiva*, `teclas` y [enlaces](ruta). Un enlace a "caja.md" lleva a /ayuda/caja.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "b"; c: Inline[] }
  | { t: "i"; c: Inline[] }
  | { t: "code"; v: string }
  | { t: "a"; href: string; c: Inline[] };

export type ListItem = { c: Inline[]; children: Block[] };
export type Block =
  | { t: "h1"; text: string }
  | { t: "h2" | "h3"; text: string; id: string }
  | { t: "p"; c: Inline[] }
  | { t: "ul"; items: ListItem[] }
  | { t: "ol"; start: number; items: ListItem[] }
  | { t: "quote"; blocks: Block[] }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] };

/** "Cómo hacerlo" → "como-hacerlo" (para anclas del índice de secciones). */
export function slugify(s: string): string {
  return s
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Sin tildes y en minúsculas: para buscar "cajon" y encontrar "cajón". */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Solo rutas internas, anclas, https y archivos .md hermanos (que pasan a /ayuda/<nombre>). */
export function safeHref(raw: string): string | null {
  const h = raw.trim();
  const md = /^(?:\.\/)?([a-z0-9-]+)\.md(#[a-z0-9-]+)?$/.exec(h);
  if (md) return `/ayuda/${md[1]}${md[2] ?? ""}`;
  if (/^\/(?!\/)[^\s]*$/.test(h) || /^#[a-z0-9-]+$/.test(h) || /^https:\/\/[^\s]+$/.test(h)) return h;
  return null;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let text = "";
  const flush = () => { if (text) { out.push({ t: "text", v: text }); text = ""; } };
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\\" && i + 1 < src.length) { text += src[i + 1]; i += 2; continue; }
    if (ch === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1) { flush(); out.push({ t: "code", v: src.slice(i + 1, end) }); i = end + 1; continue; }
    }
    if (ch === "*" && src[i + 1] === "*") {
      const end = src.indexOf("**", i + 2);
      if (end > i + 2) { flush(); out.push({ t: "b", c: parseInline(src.slice(i + 2, end)) }); i = end + 2; continue; }
    }
    if ((ch === "*" || ch === "_") && src[i + 1] !== ch && src[i + 1] !== " ") {
      const end = src.indexOf(ch, i + 1);
      // "_" solo como cursiva si no va pegado a letras (evita romper nombres_con_guion)
      const okUnderscore = ch !== "_" || ((i === 0 || /\W/.test(src[i - 1])) && (end + 1 >= src.length || /\W/.test(src[end + 1])));
      if (end > i + 1 && src[end - 1] !== " " && okUnderscore) { flush(); out.push({ t: "i", c: parseInline(src.slice(i + 1, end)) }); i = end + 1; continue; }
    }
    if (ch === "[") {
      const close = src.indexOf("](", i + 1);
      const end = close > 0 ? src.indexOf(")", close + 2) : -1;
      if (close > i && end > close) {
        const href = safeHref(src.slice(close + 2, end));
        const label = parseInline(src.slice(i + 1, close));
        flush();
        if (href) out.push({ t: "a", href, c: label }); else out.push(...label);
        i = end + 1;
        continue;
      }
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

/** Texto plano de un trozo en línea (para buscar y para comparar celdas). */
export function inlineText(c: Inline[]): string {
  return c.map((n) => (n.t === "text" || n.t === "code" ? n.v : inlineText(n.c))).join("");
}

const indentOf = (l: string) => l.length - l.trimStart().length;
const LIST = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/;
const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => parseInline(c.trim()));

export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  return parseLines(lines, new Map());
}

function parseLines(lines: string[], ids: Map<string, number>): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  const uniqueId = (text: string) => {
    const base = slugify(text) || "seccion";
    const n = ids.get(base) ?? 0;
    ids.set(base, n + 1);
    return n ? `${base}-${n + 1}` : base;
  };
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || /^<!--.*-->\s*$/.test(line.trim())) { i++; continue; }
    // Comentario HTML de varias líneas: se ignora (sirve para notas a quien edita)
    if (line.trim().startsWith("<!--")) { while (i < lines.length && !lines[i].includes("-->")) i++; i++; continue; }
    const h = /^(#{1,3})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const text = h[2];
      if (h[1].length === 1) blocks.push({ t: "h1", text });
      else blocks.push({ t: h[1].length === 2 ? "h2" : "h3", text, id: uniqueId(text) });
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const inner: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { inner.push(lines[i].replace(/^\s*>\s?/, "")); i++; }
      blocks.push({ t: "quote", blocks: parseLines(inner, ids) });
      continue;
    }
    if (isTableRow(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && isTableRow(lines[i])) { rows.push(cells(lines[i])); i++; }
      blocks.push({ t: "table", head, rows });
      continue;
    }
    const li = LIST.exec(line);
    if (li) {
      const base = indentOf(line);
      const ordered = !li[2];
      const items: ListItem[] = [];
      while (i < lines.length) {
        const m = LIST.exec(lines[i]);
        if (!m || indentOf(lines[i]) !== base || !m[2] !== ordered) break;
        let text = m[4];
        const nested: string[] = [];
        i++;
        // Continuación del ítem (texto con sangría) o lista anidada
        while (i < lines.length && lines[i].trim() && (indentOf(lines[i]) > base || (!LIST.exec(lines[i]) && !/^\s*[>|#]/.test(lines[i])))) {
          if (indentOf(lines[i]) > base && (LIST.exec(lines[i]) || nested.length)) nested.push(lines[i]);
          else text += " " + lines[i].trim();
          i++;
        }
        // Un renglón en blanco entre ítems de la misma lista no la corta
        if (i < lines.length && !lines[i].trim() && i + 1 < lines.length) {
          const next = LIST.exec(lines[i + 1]);
          if (next && indentOf(lines[i + 1]) === base && !next[2] === ordered) i++;
        }
        const minIndent = nested.length ? Math.min(...nested.map(indentOf)) : 0;
        items.push({ c: parseInline(text), children: nested.length ? parseLines(nested.map((l) => l.slice(minIndent)), ids) : [] });
      }
      blocks.push(ordered ? { t: "ol", start: Number(li[3]) || 1, items } : { t: "ul", items });
      continue;
    }
    // Párrafo: líneas seguidas hasta un renglón en blanco o el inicio de otro bloque
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^#{1,3}\s/.test(lines[i]) && !/^\s*>/.test(lines[i]) && !LIST.exec(lines[i]) && !isTableRow(lines[i])) {
      para.push(lines[i].trim());
      i++;
    }
    if (para.length) blocks.push({ t: "p", c: parseInline(para.join(" ")) });
    else i++;
  }
  return blocks;
}

/** Texto plano de bloques (para el buscador). */
export function blocksText(blocks: Block[]): string {
  return blocks.map((b) => {
    switch (b.t) {
      case "h1": case "h2": case "h3": return b.text;
      case "p": return inlineText(b.c);
      case "ul": case "ol": return b.items.map((it) => `${inlineText(it.c)} ${blocksText(it.children)}`).join(" ");
      case "quote": return blocksText(b.blocks);
      case "table": return [b.head, ...b.rows].map((r) => r.map(inlineText).join(" ")).join(" ");
    }
  }).join(" ").replace(/\s+/g, " ").trim();
}

export type Section = { id: string; title: string; blocks: Block[] };

/** Parte el documento por títulos ##: lo de antes del primero queda como introducción (id ""). */
export function sections(blocks: Block[]): { title: string | null; intro: Block[]; sections: Section[] } {
  let title: string | null = null;
  const intro: Block[] = [];
  const out: Section[] = [];
  for (const b of blocks) {
    if (b.t === "h1") { title ??= b.text; continue; }
    if (b.t === "h2") { out.push({ id: b.id, title: b.text, blocks: [] }); continue; }
    (out.length ? out[out.length - 1].blocks : intro).push(b);
  }
  return { title, intro, sections: out };
}
