// The diary files agents write (AGENT_GUIDE.md section 8): path to date, and the little Markdown they use.

/** "diary/2026/12-11.md" -> "2026-12-11"; null for anything else. Same shape as readable_file in github.rs. */
export function diaryDate(path: string): string | null {
  const m = /^diary\/(\d{4})\/(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\.md$/.exec(path);
  return m && `${m[1]}-${m[2]}-${m[3]}`;
}

export type Block =
  | { kind: "h"; level: number; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "p"; text: string };

/** Headings, "-" lists and paragraphs; front matter is dropped. Anything else stays as written, line breaks kept. */
export function parseDiary(md: string): Block[] {
  const body = md.replace(/^﻿/, "").replace(/\r\n?/g, "\n").replace(/^---\n(?:.*\n)*?---(?:\n|$)/, "");
  const out: Block[] = [];
  let open: Block | undefined; // list or paragraph still taking lines
  for (const line of body.split("\n")) {
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    const li = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (!line.trim()) open = undefined;
    else if (h) {
      out.push({ kind: "h", level: h[1].length, text: h[2].trim() });
      open = undefined;
    } else if (li) {
      if (open?.kind !== "ul") out.push((open = { kind: "ul", items: [] }));
      open.items.push(li[1]);
    } else if (open?.kind === "ul" && /^\s/.test(line)) open.items[open.items.length - 1] += "\n" + line.trim();
    else if (open?.kind === "p") open.text += "\n" + line.trim();
    else out.push((open = { kind: "p", text: line.trim() }));
  }
  return out;
}
