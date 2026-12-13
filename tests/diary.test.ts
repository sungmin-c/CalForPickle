import { describe, expect, it } from "vitest";
import { diaryDate, diaryText, matchDiary, parseDiary, splitMatches } from "../src/diary";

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
