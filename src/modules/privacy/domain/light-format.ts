/**
 * The light format of legal texts (D126). Plain text, never HTML. Blocks are separated by blank lines:
 * `## ` heading, `### ` subheading, `- ` bullets, `1. ` numbered items, `**bold**` inside a line.
 * Anything else is a paragraph (single line breaks inside it become spaces).
 */
export type Inline = { kind: "text"; text: string } | { kind: "strong"; text: string };

export type Block =
  | { kind: "heading"; level: 2 | 3; content: Inline[] }
  | { kind: "paragraph"; content: Inline[] }
  | { kind: "list"; ordered: boolean; /** Number of the first item (ordered lists keep the author's number). */ start: number; items: Inline[][] };

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of line.matchAll(/\*\*(.+?)\*\*/g)) {
    if (m.index > last) out.push({ kind: "text", text: line.slice(last, m.index) });
    out.push({ kind: "strong", text: m[1] ?? "" });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ kind: "text", text: line.slice(last) });
  return out;
}

const ORDERED = /^(\d{1,9})\.\s+(\S.*)$/;

export function parseLegalText(body: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; start: number; items: Inline[][] } | null = null;

  const flush = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", content: parseInline(paragraph.join(" ")) });
    if (list) blocks.push({ kind: "list", ordered: list.ordered, start: list.start, items: list.items });
    paragraph = [];
    list = null;
  };
  const pushItem = (ordered: boolean, text: string, number = 1) => {
    if (paragraph.length || (list && list.ordered !== ordered)) flush();
    list ??= { ordered, start: number, items: [] };
    list.items.push(parseInline(text));
  };

  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    const orderedMatch = ORDERED.exec(line);
    if (line === "") flush();
    else if (line.startsWith("### ") && line.slice(4).trim()) {
      flush();
      blocks.push({ kind: "heading", level: 3, content: parseInline(line.slice(4).trim()) });
    } else if (line.startsWith("## ") && line.slice(3).trim()) {
      flush();
      blocks.push({ kind: "heading", level: 2, content: parseInline(line.slice(3).trim()) });
    } else if (line.startsWith("- ") && line.slice(2).trim()) pushItem(false, line.slice(2).trim());
    else if (orderedMatch) pushItem(true, (orderedMatch[2] ?? "").trim(), Number(orderedMatch[1]));
    else {
      if (list) flush();
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}
