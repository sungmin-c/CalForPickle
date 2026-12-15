import { describe, expect, it } from "vitest";
import { appendedPart, checkOf, dayPath, diaryDate, diaryText, fitLong, groupByMonth, joinDiary, layoutPath, layoutText, matchDiary, parseDiary, parseLayout, photoPath, placePhoto, sizePhoto, splitFront, splitMatches, toggleCheck } from "../src/diary";

describe("diary search", () => {
  const long = "2026년 12월 5일 (토)";
  const m = (q: string, body?: string) => matchDiary(q, "2026-12-05", long, body);

  it("matches dates written the usual ways", () => {
    for (const q of ["2026-12-05", "12-05", "12/5", "12.5", "12.05.", "2026.12.5", "12월 5일", "12월5일", "12월", "2026-12", " 12/5 "])
      expect(m(q), q).toBe(true);
    for (const q of ["12/6", "11/5", "2025.12.5", "12월 15일"]) expect(m(q), q).toBe(false);
  });

  it("matches the long date as shown, case ignored", () => {
    expect(matchDiary("sat", "2026-12-05", "Sat, Dec 5, 2026")).toBe(true);
    expect(matchDiary("dec 5", "2026-12-05", "Sat, Dec 5, 2026")).toBe(true);
  });

  it("matches words in the body only once the body is loaded", () => {
    expect(m("코스트코")).toBe(false);
    expect(m("코스트코", "오늘 코스트코에 갔다")).toBe(true);
    expect(m("COSTCO", "went to Costco")).toBe(true);
    expect(m("헬스", "오늘 코스트코에 갔다")).toBe(false);
  });

  it("an empty query matches everything", () => {
    expect(m("")).toBe(true);
    expect(m("   ")).toBe(true);
  });

  it("searches the text a reader sees, not the front matter", () => {
    const text = diaryText("---\nwriter: Pickle\n---\n## 오늘\n- 코스트코\n\n좋았다.\n");
    expect(text).toContain("코스트코");
    expect(text).toContain("좋았다.");
    expect(text).not.toContain("Pickle");
  });
});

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

  it("groups newest-first entries by year, then month, keeping the order", () => {
    const e = ["2026-12-14", "2026-12-01", "2026-03-05", "2025-12-31"].map((date) => ({ date }));
    expect(groupByMonth(e)).toEqual([
      { year: "2026", months: [{ month: "2026-12", entries: [e[0], e[1]] }, { month: "2026-03", entries: [e[2]] }] },
      { year: "2025", months: [{ month: "2025-12", entries: [e[3]] }] },
    ]);
    expect(groupByMonth([])).toEqual([]);
  });

  it("keeps text it does not understand as written", () => {
    expect(parseDiary("12. 11 <b>**x**</b>\n---")).toEqual([{ kind: "p", text: "12. 11 <b>**x**</b>\n---" }]);
    expect(parseDiary("")).toEqual([]);
  });
});

// Word search highlights the word in the shown entry: odd parts are the matches.
describe("splitMatches", () => {
  it("splits around every match, case ignored", () => {
    expect(splitMatches("Erika met erika", "ERIKA")).toEqual(["", "Erika", " met ", "erika", ""]);
  });
  it("treats the query as plain text, not a pattern", () => {
    expect(splitMatches("a.b axb", "a.b")).toEqual(["", "a.b", " axb"]);
  });
  it("leaves text whole for a blank query", () => {
    expect(splitMatches("hello", "  ")).toEqual(["hello"]);
  });
});

// Writing in the app: checkboxes, appending below, and telling an agent's append from a rewrite.
describe("diary writing", () => {
  it("reads a checkbox list item", () => {
    expect(checkOf("[ ] Study")).toEqual({ done: false, text: "Study" });
    expect(checkOf("[x] Run")).toEqual({ done: true, text: "Run" });
    expect(checkOf("[X] ")).toEqual({ done: true, text: "" });
    expect(checkOf("Study")).toBeNull();
    expect(checkOf("[link](x)")).toBeNull();
  });

  it("toggles the nth checkbox of the body, front matter and line endings kept", () => {
    const md = "---\r\ntags: [a]\r\n---\r\n- [ ] a\r\n- b\r\n  - [x] c\r\n[ ] not a list\r\n";
    expect(toggleCheck(md, 0)).toBe(md.replace("- [ ] a", "- [x] a"));
    expect(toggleCheck(md, 1)).toBe(md.replace("- [x] c", "- [ ] c"));
    expect(toggleCheck(md, 2)).toBe(md);
    // the same boxes, in the same order, as parseDiary shows
    const items = parseDiary(md).flatMap((b) => (b.kind === "ul" ? b.items : []));
    expect(items.filter((t) => checkOf(t))).toEqual(["[ ] a", "[x] c"]);
  });

  it("splits off front matter", () => {
    expect(splitFront("---\ndate: x\n---\nhi\n")).toEqual(["---\ndate: x\n---\n", "hi\n"]);
    expect(splitFront("hi\n")).toEqual(["", "hi\n"]);
  });

  it("joins parts with one blank line and a final newline", () => {
    expect(joinDiary("## A\n- x\n\n", "  my words \n")).toBe("## A\n- x\n\nmy words\n");
    expect(joinDiary("", "first")).toBe("first\n");
    expect(joinDiary("", " ")).toBe("");
  });

  it("finds what an agent appended, and nothing when the text was rewritten", () => {
    expect(appendedPart("mine\n", "mine\n\n## Done today\n- x\n")).toBe("\n## Done today\n- x\n");
    expect(appendedPart("mine\n", "mine\n")).toBe("");
    expect(appendedPart("mine\n", "changed\n")).toBeNull();
    expect(appendedPart("", "new file\n")).toBe("new file\n");
  });
});

describe("diary photos", () => {
  const md = "diary/2026/12-14.md";
  const p = { file: "a1.jpg", x: 0.2, y: 100, w: 0.4 };

  it("keeps places next to the day file and photos in the day's folder", () => {
    expect(layoutPath(md)).toBe("diary/2026/12-14.json");
    expect(photoPath(md, "a1.jpg")).toBe("diary/2026/12-14/a1.jpg");
  });

  it("lists a day that has only photos, with its text file's path", () => {
    expect(diaryDate("diary/2026/12-14.json")).toBe("2026-12-14");
    expect(dayPath("diary/2026/12-14.json")).toBe(md);
    expect(dayPath(md)).toBe(md);
  });

  it("reads places leniently and writes them back", () => {
    const text = layoutText([p]);
    expect(parseLayout(text)).toEqual([p]);
    expect(text.endsWith("\n")).toBe(true);
    for (const t of [undefined, "", "nope", "null", '{"photos":3}']) expect(parseLayout(t), t).toEqual([]);
    const odd = { photos: [p, { file: "../x.jpg", x: 0, y: 0, w: 0.3 }, { file: "b.jpg", x: "1", y: 0, w: 0.3 }, { file: "c.jpg", x: 0.9, y: -5, w: 0.5 }] };
    expect(parseLayout(JSON.stringify(odd))).toEqual([p, { file: "c.jpg", x: 0.5, y: 0, w: 0.5 }]);
  });

  it("shrinks the long side to 1600 and never enlarges", () => {
    expect(fitLong(4000, 3000)).toEqual([1600, 1200]);
    expect(fitLong(3000, 4000)).toEqual([1200, 1600]);
    expect(fitLong(800, 600)).toEqual([800, 600]);
    expect(fitLong(5000, 1)).toEqual([1600, 1]);
  });

  it("moves inside the page: not past either side or above the top", () => {
    expect(placePhoto(p, 100, 50, 1000)).toEqual({ ...p, x: 0.3, y: 150 });
    expect(placePhoto(p, -1000, -500, 1000)).toEqual({ ...p, x: 0, y: 0 });
    expect(placePhoto(p, 1000, 0, 1000)).toEqual({ ...p, x: 0.6 });
  });

  it("resizes from the corner between a small minimum and the right edge", () => {
    expect(sizePhoto(p, 100, 1000)).toEqual({ ...p, w: 0.5 });
    expect(sizePhoto(p, -1000, 1000).w).toBe(0.1);
    expect(sizePhoto(p, 1000, 1000).w).toBe(0.8);
  });
});
