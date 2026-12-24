// A day cell as a checklist: one line = one task due that day.
import type { Task } from "../model";

/** A line being edited in a cell. */
export interface Draft {
  id: string;
  title: string;
  done: boolean;
  doneAt?: number; // when it was checked in this edit
}

/** The day's lines are edited as one text. Give each line of the edited text its task back: lines that are unchanged at the
 *  start and at the end keep theirs, the changed block in between reuses the old ids in order (a new line gets a fresh id,
 *  a surplus old one is dropped). So a line that only moved down (Enter before it) keeps its id and done flag. */
export function reflow(old: Draft[], lines: string[], blank: () => Draft): Draft[] {
  let a = 0;
  while (a < old.length && a < lines.length && old[a].title === lines[a]) a++;
  let b = 0;
  while (b < old.length - a && b < lines.length - a && old[old.length - 1 - b].title === lines[lines.length - 1 - b]) b++;
  const was = old.slice(a, old.length - b);
  const mid = lines.slice(a, lines.length - b).map((title, k) => (was[k] ? { ...was[k], title } : { ...blank(), title }));
  return [...old.slice(0, a), ...mid, ...old.slice(old.length - b)];
}

export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const rank = (t: Task) => (t.status === "done" ? 1 : 0);

/** That day's live tasks in display order: open before done, then order, then unordered (imported) by title. */
export function dayList(tasks: Task[], day: string): Task[] {
  return tasks
    .filter((t) => !t.deleted && t.due === day)
    .sort((a, b) => rank(a) - rank(b) || (a.order ?? Infinity) - (b.order ?? Infinity) || cmp(a.title, b.title) || cmp(a.id, b.id));
}

/** Tasks to save after editing a cell: blank lines drop, missing originals are deleted. Open lines are numbered in line order.
 *  A line checked off goes below every other, in the order they were checked, and keeps its place in `openOrder`;
 *  that place stays counted in the numbering, so unchecking puts it back. */
export function commitDay(day: string, original: Task[], drafts: Draft[]): Task[] {
  const byId = new Map(original.map((t) => [t.id, t]));
  const lines = drafts
    // An untouched untitled task stays: only a line the user blanked is dropped.
    .filter((d) => d.title.trim() || byId.get(d.id)?.title === d.title)
    .map((d) => {
      const prev = byId.get(d.id);
      const status: Task["status"] = d.done ? "done" : prev && prev.status !== "done" ? prev.status : "todo";
      const title = d.title.trim();
      const next: Task = prev
        ? { ...prev, title, status }
        : { id: d.id, title, status, due: day, notes: "", updatedAt: "", deleted: false };
      if (!d.done) delete next.openOrder;
      return { d, prev, next };
    });

  // Places: open and newly checked lines in line order, with the remembered places of checked (or just unchecked) ones merged back.
  const held = lines.filter((l) => l.prev?.status === "done" && l.prev.openOrder !== undefined).sort((a, b) => a.prev!.openOrder! - b.prev!.openOrder!);
  const places: typeof lines = [];
  let h = 0;
  for (const l of lines) {
    if (held.includes(l) || (l.d.done && l.prev?.status === "done")) continue;
    while (h < held.length && held[h].prev!.openOrder! < (l.prev?.order ?? -1)) places.push(held[h++]);
    places.push(l);
  }
  places.push(...held.slice(h));
  places.forEach((l, i) => {
    if (l.d.done) l.next.openOrder = i;
    else l.next.order = i;
  });

  let last = Math.max(places.length - 1, ...lines.map((l) => (l.d.done ? l.prev?.order ?? -1 : -1)));
  for (const l of lines) if (l.d.done && l.prev?.status === "done") l.next.order = l.prev.order ?? ++last;
  const fresh = lines.filter((l) => l.d.done && l.prev?.status !== "done").sort((a, b) => (a.d.doneAt ?? 0) - (b.d.doneAt ?? 0));
  for (const l of fresh) l.next.order = ++last;

  const keys = ["title", "status", "order", "openOrder"] as const;
  const out = lines.filter(({ prev, next }) => !prev || keys.some((k) => prev[k] !== next[k])).map((l) => l.next);
  const kept = new Set(lines.map((l) => l.d.id));
  for (const t of original) if (!kept.has(t.id)) out.push({ ...t, deleted: true });
  return out;
}

/** commitDay for an edit that stayed open while a sync could land: `opened` is the day as the editor got it, `tasks` everything now.
 *  Only what the person changed is applied, so a task that arrived meanwhile is not taken for a deleted line and a change made elsewhere is kept. */
export function commitEdit(day: string, opened: Task[], tasks: Task[], drafts: Draft[]): Task[] {
  return commitDay(day, opened, drafts).map((next) => {
    const was = opened.find((t) => t.id === next.id), cur = tasks.find((t) => t.id === next.id);
    if (!was || !cur || (cur.deleted && next.title !== was.title)) return next; // words typed into a line deleted elsewhere bring it back
    const changed = (["title", "status", "order", "openOrder", "deleted"] as const).filter((k) => next[k] !== was[k]);
    const out: Task = { ...cur, ...Object.fromEntries(changed.map((k) => [k, next[k]])) };
    if (out.openOrder === undefined) delete out.openOrder;
    return out;
  });
}

/** Tasks to save after a click on one checkbox of a day cell. */
export function toggleDone(day: string, list: Task[], id: string): Task[] {
  return commitDay(day, list, list.map((t) => ({ id: t.id, title: t.title, done: (t.status === "done") !== (t.id === id) })));
}

/** How many of a cell's rows to show, given each row's bottom edge in the list box (ascending).
 *  When they don't all fit, the rows left of the "+N" row (`more` px tall with its gap) are the ones that still leave room for it.
 *  A first row taller than the whole cell (a long task, wrapped) is shown anyway, clipped, rather than only "+N". */
export function fitRows(bottoms: number[], avail: number, more = 24): number {
  const k = bottoms.findIndex((b) => b > avail + 1); // 1px slack: zoom and DPI scaling give fractional edges
  if (k < 0) return bottoms.length;
  // A cell that holds one 20px row but not that row plus "+N" (narrow window, short cells) shows only "+N": row and "+N" together push "+N" past the edge, half cut.
  if (k === 0) return bottoms.length > 1 && avail + 1 >= more - 4 && avail + 1 < 2 * more - 4 ? 0 : 1;
  let m = k;
  while (m > 0 && bottoms[m - 1] + more > avail + 1) m--;
  return m;
}

/** Lines a task may show when it alone is taller than its cell: whole lines only (the rest ends in "…"),
 *  leaving `more` px for "+N" when other rows are hidden. 2px is the span's vertical padding. */
export function clampLines(avail: number, lineHeight: number, more: number): number {
  return Math.max(1, Math.floor((avail - more - 2) / lineHeight));
}

/** Runs `fn` at once for the first `lead` calls of a burst (calls less than `ms` apart), and once `ms` after
 *  the last call if the burst went past them. A pin toggle (window style, window, then the notice bar: up to three
 *  changes) re-measures before paint; continuous resizing (window drag, the memo panel transition) measures at its
 *  start and after it stops.
 *  ponytail: a burst is counted, not classified; a discrete change of 4+ steps would show stale rows for `ms`. */
export function settle(fn: () => void, ms: number, lead = 3): [call: () => void, cancel: () => void] {
  let t: ReturnType<typeof setTimeout> | undefined;
  let n = 0;
  const call = () => {
    if (n++ < lead) fn();
    clearTimeout(t);
    t = setTimeout(() => {
      if (n > lead) fn();
      n = 0;
    }, ms);
  };
  return [call, () => clearTimeout(t)];
}

/** The box a wheel turn of `dy` px should scroll: the nearest scrollable one from `el` up that can still move that way,
 *  so a box at its end hands the wheel to the one around it, as the browser's own scroll chaining does.
 *  `at` is where a box will be (a glide's target), `overflowY` its computed style. Within 1px counts as the end. */
export function wheelTarget<T extends { parentElement: T | null; scrollHeight: number; clientHeight: number }>(
  el: T | null, dy: number, at: (el: T) => number, overflowY: (el: T) => string,
): T | null {
  for (; el; el = el.parentElement) {
    const oy = overflowY(el), max = el.scrollHeight - el.clientHeight;
    if ((oy !== "auto" && oy !== "scroll") || max <= 0) continue;
    if (dy > 0 ? at(el) < max - 1 : at(el) > 1) return el;
  }
  return null;
}
