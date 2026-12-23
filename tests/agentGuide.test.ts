import { describe, expect, it } from "vitest";
import { agentGuide } from "../src/agentGuide";

describe("agentGuide §8 diary routine", () => {
  const g = agentGuide({ diaryWriter: "Pickle", lang: "ko" });
  it("runs at 00:00 and writes the day that just ended", () => {
    expect(g).toContain("routine at 00:00");
    expect(g).toContain("yesterday");
    expect(g).not.toContain("23:00");
  });
});
