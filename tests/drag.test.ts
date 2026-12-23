import { describe, expect, it } from "vitest";
import { DRAG_PX, moved, release } from "../src/ui/drag";

const press = { id: "a", x: 100, y: 100 };

describe("moved", () => {
  it("needs DRAG_PX px of travel, in any direction", () => {
    expect(DRAG_PX).toBe(4);
    expect(moved(press, 103, 100)).toBe(false);
    expect(moved(press, 100, 104)).toBe(true);
    expect(moved(press, 103, 103)).toBe(true); // 4.24 px diagonally
  });
});

describe("release", () => {
  it("is a plain click when nothing was pressed on a draggable, or the pointer stayed put", () => {
    expect(release(null, 500, 500)).toBe("click");
    expect(release(press, 102, 101)).toBe("click");
  });
  it("is a drop once it travelled", () => {
    expect(release(press, 160, 100)).toBe("drop");
  });
  it("is swallowed after Esc, whether or not it travelled", () => {
    expect(release({ ...press, cancelled: true }, 160, 100)).toBe("swallow");
    expect(release({ ...press, cancelled: true }, 101, 100)).toBe("swallow");
  });
});
