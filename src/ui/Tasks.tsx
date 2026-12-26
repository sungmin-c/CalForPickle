import { useEffect, useRef, useState } from "preact/hooks";
import { tr } from "../i18n";
import type { Task } from "../model";
import { SWATCHES } from "./Dialogs";
import { Trash } from "./icons";
import { panelOrder, topOrder } from "./move";

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function meta(t: Task, today: string): { text: string; late: boolean } {
  const bits: string[] = [];
  const late = !!t.due && t.due < today && t.status !== "done";
  if (t.due) bits.push(tr.dueBy(t.due, late));
  if (t.status === "doing") bits.push(tr.doing);
  if (t.priority === "high") bits.push(tr.highPriority);
  if (t.priority === "low") bits.push(tr.lowPriority);
  return { text: bits.join(" · "), late };
}

/** The panel: undated tasks as cards, newest on top. A card is dragged onto a day (data-drag, drag.ts) and a day line back onto the panel (data-drop-panel). */
export function TaskPanel(p: { tasks: Task[]; today: string; onSave: (t: Task) => void; onSaveTasks: (t: Task[]) => void; onOpen: (t: Task) => void }) {
  const [title, setTitle] = useState("");
  const [colorOf, setColorOf] = useState(""); // the card whose colours are showing
  const [sel, setSel] = useState<Set<string> | null>(null); // done list in select mode: the ids picked for delete
  const [ask, setAsk] = useState(false); // asking before the delete
  const [dropId, setDropId] = useState(""); // done card waiting for its delete to be confirmed
  // Dated tasks live in their day cell; the panel keeps only the undated ones.
  const live = p.tasks.filter((t) => !t.deleted && !t.due);
  const open = live.filter((t) => t.status !== "done").sort(panelOrder);
  const done = live.filter((t) => t.status === "done").sort((a, b) => cmp(b.updatedAt, a.updatedAt));
  const picked = sel ? done.filter((t) => sel.has(t.id)) : [];

  const bar = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  // The button that was pressed is swapped out, so focus moves to the new bar (the confirm lands on Cancel, not on the delete).
  useEffect(() => {
    if (first.current) return void (first.current = false);
    bar.current?.querySelector<HTMLElement>(ask ? "button:not(.danger)" : "button")?.focus();
  }, [!!sel, ask]);
  // Nothing left to pick (synced away): leave the mode.
  useEffect(() => {
    if (!done.length) (setSel(null), setAsk(false));
  }, [done.length]);

  const add = (ev: SubmitEvent) => {
    ev.preventDefault();
    if (!title.trim()) return;
    p.onSave({ id: crypto.randomUUID(), title: title.trim(), status: "todo", order: topOrder(p.tasks), notes: "", updatedAt: "", deleted: false });
    setTitle("");
  };
  const paint = (t: Task, color?: string) => {
    setColorOf("");
    const next = { ...t };
    if (color) next.color = color;
    else delete next.color;
    p.onSave(next);
  };
  const flip = (id: string) => {
    const next = new Set(sel);
    if (!next.delete(id)) next.add(id);
    setSel(next);
  };
  const del = () => {
    p.onSaveTasks(picked.map((t) => ({ ...t, deleted: true })));
    setSel(null);
    setAsk(false);
  };

  const row = (t: Task) => {
    const m = meta(t, p.today);
    const isDone = t.status === "done";
    const pick = !!sel && isDone; // select mode: the whole row picks itself for delete, and it no longer drags
    const on = pick && !!sel?.has(t.id);
    const dot = <i class="dot" aria-hidden="true" style={{ background: t.color ?? "transparent" }} />;
    return (
      <li key={t.id} class={`task card${t.color && !isDone ? " tint" : ""}${isDone ? " isdone" : ""}${on ? " picked" : ""}`}
        data-drag={pick ? undefined : t.id} style={t.color ? { "--c": t.color } : undefined}
        // preventDefault: a click on the box or its label must not also toggle it natively.
        onClick={pick ? (ev) => (ev.preventDefault(), ask || flip(t.id)) : undefined}>
        <label class="hit">
          <input type="checkbox" checked={pick ? on : isDone} aria-label={pick ? tr.donePick(t.title) : tr.doneLabel(t.title)}
            onChange={pick ? undefined : () => p.onSave({ ...t, status: isDone ? "todo" : "done" })} />
        </label>
        {pick ? dot : (
          <button type="button" class="dotbtn" aria-expanded={colorOf === t.id} aria-label={tr.cardColor(t.title)}
            onClick={() => setColorOf(colorOf === t.id ? "" : t.id)}>{dot}</button>
        )}
        <button type="button" class="task-title" tabIndex={pick ? -1 : undefined} onClick={pick ? undefined : () => p.onOpen(t)}>
          <span class={isDone ? "done" : ""}>{t.title || tr.untitled}</span>
          {m.text && <span class={`meta${m.late ? " late" : ""}`}>{m.text}</span>}
        </button>
        {isDone && !sel && (
          <button type="button" class="icon" title={tr.delete} aria-label={`${tr.delete}: ${t.title || tr.untitled}`}
            onClick={() => setDropId(t.id)}><Trash /></button>
        )}
        {dropId === t.id && isDone && !sel && (
          <div class="confirm" role="group" aria-label={tr.delete}>
            <p>{tr.confirmDeleteMemo(t.title || tr.untitled)}</p>
            <div class="actions">
              <button type="button" class="danger" onClick={() => (setDropId(""), p.onSave({ ...t, deleted: true }))}>{tr.delete}</button>
              <button type="button" onClick={() => setDropId("")}>{tr.cancel}</button>
            </div>
          </div>
        )}
        {colorOf === t.id && !pick && (
          <div class="swatches" role="group" aria-label={tr.color}>
            <button type="button" class="swatch none" aria-pressed={!t.color} aria-label={tr.noColor} title={tr.noColor} onClick={() => paint(t)} />
            {SWATCHES.map((c, k) => (
              <button key={c} type="button" class="swatch" style={{ background: c }} aria-pressed={t.color === c}
                aria-label={tr.colorNames[k]} title={tr.colorNames[k]} onClick={() => paint(t, c)} />
            ))}
          </div>
        )}
      </li>
    );
  };

  return (
    <aside class="tasks" aria-label={tr.memo} data-drop-panel>
      <div class="tasks-in">
      <form onSubmit={add} class="field">
        <label for="new-task">{tr.newMemo}</label>
        <input id="new-task" value={title} onInput={(e) => setTitle(e.currentTarget.value)} placeholder={tr.memoPlaceholder} />
      </form>
      {open.length ? <ul class="cards">{open.map(row)}</ul> : <p class="empty">{tr.noTasks}</p>}
      {done.length > 0 && (
        <details>
          <summary>{tr.doneCount(done.length)}</summary>
          <div ref={bar}>
            {ask ? (
              <div class="confirm" role="group" aria-label={tr.delete}>
                <p>{tr.doneDeleteQ(picked.length)}</p>
                <div class="actions">
                  <button type="button" class="danger" onClick={del}>{tr.delete}</button>
                  <button type="button" onClick={() => setAsk(false)}>{tr.cancel}</button>
                </div>
              </div>
            ) : sel ? (
              <div class="donebar">
                <button type="button" onClick={() => setSel(picked.length === done.length ? new Set() : new Set(done.map((t) => t.id)))}>
                  {picked.length === done.length ? tr.doneSelectNone : tr.doneSelectAll}
                </button>
                <span class="spacer" />
                <button type="button" class="danger" disabled={!picked.length} onClick={() => setAsk(true)}>
                  {picked.length ? tr.doneDeleteN(picked.length) : tr.delete}
                </button>
                <button type="button" onClick={() => setSel(null)}>{tr.cancel}</button>
              </div>
            ) : (
              <div class="donebar end"><button type="button" onClick={() => setSel(new Set())}>{tr.doneSelect}</button></div>
            )}
          </div>
          <ul class="cards">{done.map(row)}</ul>
        </details>
      )}
      </div>
    </aside>
  );
}
