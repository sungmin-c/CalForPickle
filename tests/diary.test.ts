import { describe, expect, it } from "vitest";
import { diaryDate, parseDiary } from "../src/diary";

describe("diary files", () => {
  it("reads the date from the path only for diary/YYYY/MM-DD.md", () => {
    expect(diaryDate("diary/2026/12-11.md")).toBe("2026-12-11");
    for (const p of ["diary/2026/13-01.md", "diary/2026/12-11.txt", "diary/12-11.md", "data/tasks.json"]) expect(diaryDate(p), p).toBeNull();
  });

  it("parses the guide's template: front matter dropped, headings, lists, paragraphs", () => {
    const md = "---\r\ndate: 2026-12-11\r\ntags: [meeting]\r\n---\r\n## Done today\r\n- 17:00 Meeting\r\n  exit 2\r\n- Study\r\n\r\n## Diary\r\nFirst line.\r\nSecond line.\r\n";
    expect(parseDiary(md)).toEqual([
      { kind: "h", level: 2, text: "Done today" },
      { kind: "ul", items: ["17:00 Meeting\nexit 2", "Study"] },
      { kind: "h", level: 2, text: "Diary" },
      { kind: "p", text: "First line.\nSecond line." },
    ]);
  });

  it("keeps text it does not understand as written", () => {
    expect(parseDiary("12. 11 <b>**x**</b>\n---")).toEqual([{ kind: "p", text: "12. 11 <b>**x**</b>\n---" }]);
    expect(parseDiary("")).toEqual([]);
  });
});
