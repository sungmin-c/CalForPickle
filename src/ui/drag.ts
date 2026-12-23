// Dragging a card or a day line (data-drag = task id) onto a day cell (data-drop-day) or the memo panel (data-drop-panel).
// Pinned, the page gets no real mouse events: desktop.rs forwards the press, the release and, while pressed, the moves; App.tsx feeds them here.

export const DRAG_PX = 4;

export const moved = (from: { x: number; y: number }, x: number, y: number) => Math.hypot(x - from.x, y - from.y) >= DRAG_PX;

/** What a release means: "drop" (it travelled), "click" (replay it as the click it is), "swallow" (Esc cancelled the drag). */
export function release(press: { x: number; y: number; cancelled?: boolean } | null, x: number, y: number): "click" | "drop" | "swallow" {
  if (!press) return "click";
  if (press.cancelled) return "swallow";
  return moved(press, x, y) ? "drop" : "click";
}

export const dragSource = (el: Element | null) => el?.closest<HTMLElement>("[data-drag]") ?? null;
/** The cell or panel under the pointer: `dataset.dropDay` is the day, absent for the panel. */
export const dropZone = (el: Element | null) => el?.closest<HTMLElement>("[data-drop-day], [data-drop-panel]") ?? null;

let ghost: HTMLElement | null = null;
let hot: HTMLElement | null = null;
let lifted: HTMLElement | null = null;

/** Draws the drag at the pointer (CSS px): a copy of the item follows it, the original dims, the zone under it lights up. */
export function dragMove(src: HTMLElement, x: number, y: number) {
  if (!ghost) {
    ghost = src.cloneNode(true) as HTMLElement;
    ghost.classList.add("ghost");
    ghost.removeAttribute("data-drag");
    ghost.setAttribute("aria-hidden", "true");
    ghost.style.width = `${src.offsetWidth}px`;
    ghost.style.fontSize = getComputedStyle(src).fontSize; // a day line is 12px only inside its cell
    document.body.append(ghost);
    lifted = src;
    src.classList.add("lifting");
  }
  ghost.style.transform = `translate(${x + 10}px, ${y + 10}px)`;
  const z = dropZone(document.elementFromPoint(x, y)); // the copy has pointer-events: none
  if (z !== hot) {
    hot?.classList.remove("drop");
    z?.classList.add("drop");
    hot = z;
  }
}

export function dragEnd() {
  ghost?.remove();
  hot?.classList.remove("drop");
  lifted?.classList.remove("lifting");
  ghost = hot = lifted = null;
}
