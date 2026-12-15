// The diary files agents write (AGENT_GUIDE.md section 8): path to date, and the little Markdown they use.

/** "diary/2026/12-11.md" (or the day's photo places, .json) -> "2026-12-11"; null for anything else. Same shape as repo_file in github.rs. */
export function diaryDate(path: string): string | null {
  const m = /^diary\/(\d{4})\/(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\.(md|json)$/.exec(path);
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

export interface MonthGroup<T> { month: string; entries: T[] } // month: "2026-12"
/** Newest-first entries -> years -> months, order kept, for the diary list. */
export function groupByMonth<T extends { date: string }>(entries: T[]): { year: string; months: MonthGroup<T>[] }[] {
  const out: { year: string; months: MonthGroup<T>[] }[] = [];
  for (const e of entries) {
    const year = e.date.slice(0, 4), month = e.date.slice(0, 7);
    let y = out[out.length - 1];
    if (y?.year !== year) out.push((y = { year, months: [] }));
    let m = y.months[y.months.length - 1];
    if (m?.month !== month) y.months.push((m = { month, entries: [] }));
    m.entries.push(e);
  }
  return out;
}

/** "[ ] Study" / "[x] Study": a list item the reader can tick (Notion-style). */
export function checkOf(item: string): { done: boolean; text: string } | null {
  const m = /^\[([ xX])\](?:\s+|$)(.*)$/s.exec(item);
  return m && { done: m[1] !== " ", text: m[2] };
}

const FRONT = /^\uFEFF?---\r?\n(?:.*\r?\n)*?---(?:\r?\n|$)/;
/** [front matter, body]; front matter is "" when there is none. */
export function splitFront(md: string): [string, string] {
  const fm = FRONT.exec(md)?.[0] ?? "";
  return [fm, md.slice(fm.length)];
}

/** Flips the nth checkbox of the body, counted in the order parseDiary shows them; the rest stays byte for byte. */
export function toggleCheck(md: string, n: number): string {
  const [fm, body] = splitFront(md);
  let k = -1;
  return fm + body.replace(/^([ \t]*[-*+][ \t]+\[)([ xX])(\](?:\s|$))/gm, (all, a, x, b) => (++k === n ? a + (x === " " ? "x" : " ") + b : all));
}

/** Parts joined by one blank line, ending in one newline; "" when all are blank. */
export function joinDiary(...parts: string[]): string {
  const s = parts.map((p) => p.trim()).filter(Boolean).join("\n\n");
  return s && s + "\n";
}

/** What was added after `known` (agents only append, AGENT_GUIDE.md section 8); null when `remote` changed it otherwise. */
export const appendedPart = (known: string, remote: string) => (remote.startsWith(known) ? remote.slice(known.length) : null);

/** A photo on a day's page: x and w are fractions of the page width (so it follows the window), y is px from the top. */
export interface Photo { file: string; x: number; y: number; w: number }

export const MIN_PHOTO_W = 0.1;
export const dayPath = (p: string) => p.replace(/\.json$/, ".md");
export const layoutPath = (md: string) => md.replace(/\.md$/, ".json");
export const photoPath = (md: string, file: string) => `${md.replace(/\.md$/, "")}/${file}`;
const round = (n: number) => Math.round(n * 1e4) / 1e4;

/** Places of one day (diary/YYYY/MM-DD.json). Anything that isn't a sane photo is dropped; positions are pulled inside the page. */
export function parseLayout(text: string | undefined): Photo[] {
  let photos: unknown;
  try {
    photos = (JSON.parse(text ?? "") as { photos?: unknown })?.photos;
  } catch {
    return [];
  }
  if (!Array.isArray(photos)) return [];
  return photos.flatMap((p: Partial<Photo>) => {
    const ok = typeof p?.file === "string" && /^[a-z0-9]{1,32}\.jpg$/.test(p.file)
      && [p.x, p.y, p.w].every((n) => typeof n === "number" && Number.isFinite(n));
    if (!ok) return [];
    const w = Math.min(1, Math.max(MIN_PHOTO_W, p.w!));
    return [{ file: p.file!, x: round(Math.min(1 - w, Math.max(0, p.x!))), y: Math.max(0, Math.round(p.y!)), w }];
  });
}

export const layoutText = (photos: Photo[]) => JSON.stringify({ photos }, null, 2) + "\n";

/** Redrawn size before upload: the long side at most `max`, never enlarged. */
export function fitLong(w: number, h: number, max = 1600): [number, number] {
  const k = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** Dragged by (dx, dy) px on a page `pageW` px wide; stays between the page's sides and below its top. */
export const placePhoto = (p: Photo, dx: number, dy: number, pageW: number): Photo =>
  ({ ...p, x: round(Math.min(1 - p.w, Math.max(0, p.x + dx / pageW))), y: Math.max(0, Math.round(p.y + dy)) });

/** The bottom-right corner dragged by dx px: the width changes, the height follows the picture. */
export const sizePhoto = (p: Photo, dx: number, pageW: number): Photo =>
  ({ ...p, w: round(Math.min(1 - p.x, Math.max(MIN_PHOTO_W, p.w + dx / pageW))) });
