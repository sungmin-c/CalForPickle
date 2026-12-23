// Where a dragged card or day line lands (App.tsx hands the drop here): a day cell or the memo panel.
import type { Task } from "../model";
import { cmp, dayList } from "./dayList";

const RANK = { high: 0, normal: 1, low: 2 };

/** A new panel card, or one dropped back on the panel, goes above every undated one. */
export const topOrder = (all: Task[]) => Math.max(-1, ...all.filter((t) => !t.deleted && !t.due).map((t) => t.order ?? -1)) + 1;

/** Panel order: the newest card (highest `order`) first. Cards without one (imported, written by an agent) follow: high priority first, then by title. */
export const panelOrder = (a: Task, b: Task) =>
  (b.order ?? -1) - (a.order ?? -1) || RANK[a.priority ?? "normal"] - RANK[b.priority ?? "normal"] || cmp(a.title, b.title);

/** The task to save after dropping `id` on a day (`day`) or on the panel (null); null when nothing changes.
 *  On a day it goes below that day's other lines (open before done, each by `order`, so the last number is the bottom either way).
 *  shortcut: a line without `order` (agent-written) still sorts after it; renumber the day if that ever matters. */
export function dropTask(all: Task[], id: string, day: string | null): Task | null {
  const t = all.find((x) => x.id === id && !x.deleted);
  if (!t || (t.due ?? null) === day) return null;
  const next: Task = { ...t };
  delete next.openOrder; // its place in the old day means nothing elsewhere
  if (day) {
    next.due = day;
    next.order = Math.max(-1, ...dayList(all, day).map((x) => x.order ?? -1)) + 1;
  } else {
    delete next.due;
    next.order = topOrder(all);
  }
  return next;
}
