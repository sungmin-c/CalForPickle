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

/** The words a reader sees (front matter dropped), for search. */
export const diaryText = (md: string) => parseDiary(md).map((b) => (b.kind === "ul" ? b.items.join("\n") : b.text)).join("\n");

/** `text` cut around each case-insensitive match of the search word, for highlighting: odd indexes are matches. */
export function splitMatches(text: string, q: string): string[] {
  const s = q.trim();
  return s ? text.split(new RegExp(`(${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "giu")) : [text];
}

/** Does the search box match this entry? Case ignored. A date matches as typed ("12/5", "12.05.", "2026-12-05",
 *  "12월 5일", "12월") or as part of the shown long date; a word matches the body once it is loaded. */
export function matchDiary(q: string, date: string, long: string, body?: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const [y, m, d] = date.split("-").map(Number);
  const md =
    /^(?:(\d{4})[-./]\s*)?(\d{1,2})[-./]\s*(\d{1,2})\.?$/.exec(s) ?? /^(?:(\d{4})년\s*)?(\d{1,2})월(?:\s*(\d{1,2})일?)?$/.exec(s);
  const byDate = !!md && (!md[1] || +md[1] === y) && +md[2] === m && (!md[3] || +md[3] === d);
  return byDate || date.includes(s) || long.toLowerCase().includes(s) || !!body?.toLowerCase().includes(s);
}
