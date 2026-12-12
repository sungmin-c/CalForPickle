import { describe, expect, it } from "vitest";
import { parseEvents, serializeEvents } from "../src/model";
import { expand } from "../src/recur";
import { overlapsItself } from "../src/ui/repeat";
import { generateUpcoming } from "../src/upcoming";
import { ev } from "./fixtures";

const allDay = (start: string, end: string, recurrence: string) => ev({ id: "r", start, end, allDay: true, recurrence });

describe("routine that covers its own next occurrence", () => {
  it("the series' last day typed into the last-day field (11/14 to 1/30, weekly) is caught", () => {
    expect(overlapsItself(allDay("2026-11-14", "2027-01-31", "FREQ=WEEKLY;BYDAY=SA"))).toBe(true);
  });
  it("back-to-back is fine: one-day daily, seven-day weekly, timed end == next start", () => {
    expect(overlapsItself(allDay("2026-11-14", "2026-11-15", "FREQ=DAILY"))).toBe(false);
    expect(overlapsItself(allDay("2026-11-14", "2026-11-21", "FREQ=WEEKLY;BYDAY=SA"))).toBe(false);
    expect(overlapsItself(ev({ id: "t", start: "2026-11-14T00:00:00+09:00", end: "2026-11-15T00:00:00+09:00", recurrence: "FREQ=DAILY" }))).toBe(false);
  });
});

describe("multi-day occurrences", () => {
  it("one that began more than two days before the range still shows", () => {
    const out = expand([allDay("2026-11-05", "2026-11-10", "FREQ=WEEKLY;BYDAY=TH")], "2026-11-08", "2026-11-09");
    expect(out.map((e) => e.start)).toEqual(["2026-11-05"]);
  });
});

describe("hidden routine", () => {
  const hidden = { ...allDay("2026-11-14", "2026-11-15", "FREQ=WEEKLY;BYDAY=SA"), hidden: true };
  it("survives a save and reload", () => {
    expect(parseEvents(serializeEvents([hidden]))[0].hidden).toBe(true);
  });
  it("is left out of upcoming.json", () => {
    expect(generateUpcoming([hidden], [], new Date("2026-11-15T07:00:00+09:00")).events).toEqual([]);
  });
});
