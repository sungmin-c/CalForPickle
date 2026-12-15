// @ts-expect-error no @types/node (same as prefs.test.ts)
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkLock, LOCK_FILE, makeLock, mustAsk, parseLock } from "../src/diaryLock";

const FAST = 1000; // the real count (600,000) takes a second per call

describe("diary password", () => {
  it("accepts the password it was made from and nothing else", async () => {
    const lock = await makeLock("일기 비번 1", FAST);
    expect(await checkLock("일기 비번 1", lock)).toBe(true);
    expect(await checkLock("일기 비번 2", lock)).toBe(false);
    expect(await checkLock("", lock)).toBe(false);
  });

  it("stores no plaintext, and a fresh salt each time", async () => {
    const a = await makeLock("hunter22", FAST);
    const b = await makeLock("hunter22", FAST);
    expect(JSON.stringify(a)).not.toContain("hunter22");
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it("uses PBKDF2 with 600,000 rounds by default", async () => {
    expect((await makeLock("x")).iter).toBe(600_000);
  });

  // A Korean IME can hand over the same syllables composed or decomposed.
  it("treats composed and decomposed Hangul as the same password", async () => {
    const lock = await makeLock("한글".normalize("NFD"), FAST);
    expect(await checkLock("한글".normalize("NFC"), lock)).toBe(true);
  });

  it("reads back what it wrote; anything else is no lock", async () => {
    const lock = await makeLock("pw12", FAST);
    expect(parseLock(JSON.stringify(lock))).toEqual(lock);
    for (const t of [null, "", "null\n", "{}", "[1]", "not json", '{"salt":"a","hash":"b","iter":"9"}'])
      expect(parseLock(t), String(t)).toBeNull();
  });

  it("asks every time, or once a day when set so", () => {
    const base = { salt: "s", hash: "h", iter: 1 };
    expect(mustAsk(base, "2026-12-14")).toBe(true);
    expect(mustAsk({ ...base, openedOn: "2026-12-14" }, "2026-12-14")).toBe(true); // "always" ignores openedOn
    expect(mustAsk({ ...base, ask: "daily" }, "2026-12-14")).toBe(true);
    expect(mustAsk({ ...base, ask: "daily", openedOn: "2026-12-13" }, "2026-12-14")).toBe(true);
    expect(mustAsk({ ...base, ask: "daily", openedOn: "2026-12-14" }, "2026-12-14")).toBe(false);
  });

  it("keeps the daily setting and the day it was opened; drops anything else", () => {
    const daily = { salt: "s", hash: "h", iter: 1, ask: "daily", openedOn: "2026-12-14" };
    expect(parseLock(JSON.stringify(daily))).toEqual(daily);
    expect(parseLock(JSON.stringify({ ...daily, ask: "weekly", openedOn: 5 }))).toEqual({ salt: "s", hash: "h", iter: 1 });
  });

  // Word search loads every diary body: they stay in memory, the diary window writes only the lock file.
  it("the diary window writes no file but the lock", () => {
    const src = readFileSync(new URL("../src/ui/Diary.tsx", import.meta.url), "utf8");
    const writes = [...src.matchAll(/tauriLocal\.write\(([^,]+),/g)].map((m) => m[1].trim());
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.every((w) => w === "LOCK_FILE")).toBe(true);
    expect(src).not.toMatch(/local_write|localStorage|sessionStorage|indexedDB/);
    expect(LOCK_FILE).toBe("diary-lock.json");
  });
});
