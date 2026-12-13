// @ts-expect-error no @types/node (same as prefs.test.ts)
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { settle } from "../src/ui/dayList";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const app = read("../src/ui/App.tsx");
const cal = read("../src/ui/Calendar.tsx");

// Calendar re-measures every cell (render all rows, measure, render again) whenever `events` changes identity
// or the grid resizes. Measured both firing needlessly: a day arrow key, and every frame of the
// 0.2s memo panel transition (12 passes, frames up to 150ms with 1,638 tasks).
describe("calendar re-measure", () => {
  it("App passes a memoized events array, not a fresh filter() per render", () => {
    expect(app).not.toMatch(/events=\{sync\.events\(\)\.filter/);
    expect(app).toMatch(/useMemo\(/);
  });

  it("Calendar re-measures on resize through settle()", () => {
    expect(cal).not.toMatch(/new ResizeObserver\(\(\) => setFit\(null\)\)/);
    expect(cal).toMatch(/settle\(\(\) => setFit\(null\), 100\)/);
  });
});

// Pinning hides the notice bar: the grid grew 862 -> 901px in one step and cells showed the old row
// count ("+N") for the 100ms wait. A single change must re-measure at once; continuous resizing still waits.
describe("settle", () => {
  afterEach(() => vi.useRealTimers());

  it("runs at once on a single change, and not again after the wait", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const [call] = settle(fn, 100);
    call();
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  // A pin toggle changes the size up to three times in a row (window style, window, then the notice bar):
  // measured 3/10 pins showing stale "+N" when only two ran at once. All three re-measure at once.
  it("three changes close together all run at once", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const [call] = settle(fn, 100);
    call();
    vi.advanceTimersByTime(30);
    call();
    vi.advanceTimersByTime(60);
    call();
    expect(fn).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("during continuous changes runs at the start and once after they stop", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const [call] = settle(fn, 100);
    for (let i = 0; i < 12; i++) {
      call();
      vi.advanceTimersByTime(16);
    }
    expect(fn).toHaveBeenCalledTimes(3);
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(4);
  });

  it("a change after a quiet period runs at once again", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const [call] = settle(fn, 100);
    call();
    vi.advanceTimersByTime(150);
    call();
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("cancel drops the pending run", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const [call, cancel] = settle(fn, 100);
    for (let i = 0; i < 4; i++) call();
    cancel();
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
