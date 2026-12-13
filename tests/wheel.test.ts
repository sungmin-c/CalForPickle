// @ts-expect-error no @types/node (same as prefs.test.ts)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { wheelTarget } from "../src/ui/dayList";

// Pinned, desktop-wheel scrolls a box by hand. It took the first scrollable box under the pointer even when that box
// was already at its end, so the settings prompt textarea swallowed the wheel and the dialog never moved.
type Box = { parentElement: Box | null; scrollTop: number; scrollHeight: number; clientHeight: number; overflowY: string };
const box = (parent: Box | null, scrollTop: number, scrollHeight = 500, clientHeight = 100, overflowY = "auto"): Box =>
  ({ parentElement: parent, scrollTop, scrollHeight, clientHeight, overflowY });
const pick = (el: Box, dy: number, at = (b: Box) => b.scrollTop) =>
  wheelTarget(el, dy, at, (b) => b.overflowY);

describe("wheelTarget", () => {
  const dialog = box(null, 50);

  it("scrolls the inner box while it can move that way", () => {
    const inner = box(dialog, 200);
    expect(pick(inner, 100)).toBe(inner);
    expect(pick(inner, -100)).toBe(inner);
  });

  it("passes to the outer box when the inner one is at its end", () => {
    expect(pick(box(dialog, 400), 100)).toBe(dialog); // bottom: 500 - 100
    expect(pick(box(dialog, 0), -100)).toBe(dialog); // top
    expect(pick(box(dialog, 399.5), 100)).toBe(dialog); // fractional scrollTop on scaled displays
  });

  it("judges by where a glide in progress will stop, not where the box is now", () => {
    const inner = box(dialog, 350);
    expect(pick(inner, 100, (b) => (b === inner ? 400 : b.scrollTop))).toBe(dialog);
  });

  it("skips boxes that don't overflow or don't scroll", () => {
    expect(pick(box(dialog, 0, 100, 100), 100)).toBe(dialog);
    expect(pick(box(dialog, 0, 500, 100, "hidden"), 100)).toBe(dialog);
  });

  it("returns null when nothing can move that way", () => {
    expect(pick(box(box(null, 0), 0), -100)).toBeNull();
  });

  it("App's desktop-wheel uses it", () => {
    const app = readFileSync(new URL("../src/ui/App.tsx", import.meta.url), "utf8");
    expect(app).toMatch(/wheelTarget\(/);
  });
});
