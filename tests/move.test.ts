import { describe, expect, it } from "vitest";
import { dropTask, panelOrder, topOrder } from "../src/ui/move";
import { task } from "./fixtures";

const D = "2026-12-23";

describe("topOrder", () => {
  it("is 0 for an empty panel and one past the highest undated card", () => {
    expect(topOrder([])).toBe(0);
    expect(topOrder([task({ id: "a" }), task({ id: "b", order: 4 }), task({ id: "c", order: 2 })])).toBe(5);
  });
  it("ignores dated and deleted tasks", () => {
    expect(topOrder([task({ id: "a", order: 3 }), task({ id: "b", order: 9, due: D }), task({ id: "c", order: 8, deleted: true })])).toBe(4);
  });
});

describe("panelOrder", () => {
  const ids = (ts: ReturnType<typeof task>[]) => ts.sort(panelOrder).map((t) => t.id);
  it("newest card first, then cards without an order (high priority first, then by title)", () => {
    const ts = [
      task({ id: "old", order: 1 }), task({ id: "new", order: 7 }),
      task({ id: "z", title: "z" }), task({ id: "a", title: "a" }), task({ id: "hi", title: "m", priority: "high" }),
    ];
    expect(ids(ts)).toEqual(["new", "old", "hi", "a", "z"]);
  });
});

describe("dropTask onto a day", () => {
  it("sets the day and goes below the day's other lines (open and done alike)", () => {
    const all = [
      task({ id: "card", order: 5 }),
      task({ id: "x", due: D, order: 0 }), task({ id: "y", due: D, order: 3 }), task({ id: "d", due: D, order: 4, status: "done" }),
    ];
    expect(dropTask(all, "card", D)).toEqual({ ...all[0], due: D, order: 5 });
  });
  it("starts at 0 on an empty day and leaves other days out of the count", () => {
    const all = [task({ id: "card" }), task({ id: "x", due: "2026-12-24", order: 9 })];
    expect(dropTask(all, "card", D)?.order).toBe(0);
  });
  it("a done task stays done and loses the remembered open place", () => {
    const all = [task({ id: "t", status: "done", due: "2026-12-20", order: 2, openOrder: 1 })];
    const out = dropTask(all, "t", D)!;
    expect(out.status).toBe("done");
    expect(out.due).toBe(D);
    expect("openOrder" in out).toBe(false);
  });
  it("does nothing on its own day, for a deleted task or for an unknown id", () => {
    const all = [task({ id: "t", due: D }), task({ id: "gone", deleted: true })];
    expect(dropTask(all, "t", D)).toBeNull();
    expect(dropTask(all, "gone", D)).toBeNull();
    expect(dropTask(all, "nope", D)).toBeNull();
  });
});

describe("dropTask onto the panel", () => {
  it("drops the day and lands above every card", () => {
    const all = [task({ id: "t", due: D, order: 0, status: "done" }), task({ id: "c1", order: 2 }), task({ id: "c2", order: 6 })];
    const out = dropTask(all, "t", null)!;
    expect("due" in out).toBe(false);
    expect(out.order).toBe(7);
    expect(out.status).toBe("done");
  });
  it("a card already on the panel stays put", () => {
    expect(dropTask([task({ id: "c" })], "c", null)).toBeNull();
  });
});
