// @ts-expect-error no @types/node (same as vite.config.ts); Vitest empties CSS imports, even ?raw
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TEXT } from "../src/i18n";
import { cellTone, contrast, MOTIF, motifOf, parseHex, THEMES } from "../src/ui/cellColor";

const css: string = readFileSync(new URL("../src/ui/app.css", import.meta.url), "utf8");

describe("parseHex", () => {
  it("takes six hex digits with or without #, any case, and returns #RRGGBB upper-case", () => {
    expect(parseHex("#aabbcc")).toBe("#AABBCC");
    expect(parseHex("  1a2B3c ")).toBe("#1A2B3C");
  });
  it("rejects everything else", () => {
    for (const bad of ["", "#abc", "#12345", "#1234567", "#12345g", "red", "##aabbcc", "#aabbcc;x"]) expect(parseHex(bad), bad).toBeUndefined();
  });
});

describe("cellTone", () => {
  it("a fill is 'light' when dark text reads better on it, 'dark' otherwise", () => {
    expect(cellTone("#FFFFFF")).toBe("light");
    expect(cellTone("#F7F5F0")).toBe("light"); // the app's own light background
    expect(cellTone("#FFF4D6")).toBe("light");
    expect(cellTone("#000000")).toBe("dark");
    expect(cellTone("#141312")).toBe("dark"); // the app's own dark background
    expect(cellTone("#14213D")).toBe("dark");
  });
});

/** The custom properties of the first rule whose selector line starts with `sel`. */
function vars(sel: string, from = 0): Record<string, string> {
  const at = css.indexOf(sel, from);
  expect(at, sel).toBeGreaterThanOrEqual(0);
  const body = css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].replace(/\s*\/\*.*$/, "").trim()]));
}

describe("calendar themes", () => {
  it.each(THEMES.filter((t) => t.bg))("$id: every text colour reads on its fill (WCAG AA 4.5:1)", ({ bg }) => {
    const p = vars(`.tone-${cellTone(bg!)} >`);
    for (const k of ["--text", "--muted", "--accent", "--sun", "--sat"]) expect(contrast(p[k], bg!), k).toBeGreaterThanOrEqual(4.5);
  });
  it.each(THEMES.filter((t) => t.bg))("$id: has a motif, and text still reads where it crosses one", ({ bg, line, motif }) => {
    expect(motif).toBeTruthy();
    expect(motifOf(bg, line)).toBe(motif);
    const mix = "#" + [1, 3, 5].map((i) => {
      const [a, b] = [bg!, line!].map((c) => parseInt(c.slice(i, i + 2), 16));
      return Math.round(a + (b - a) * MOTIF).toString(16).padStart(2, "0");
    }).join("");
    const tone = `.tone-${cellTone(bg!)} >`, p = { ...vars(tone), ...vars(`:where(.motif)${tone}`) };
    for (const k of ["--text", "--muted", "--accent", "--sun", "--sat"]) expect(contrast(p[k], mix), k).toBeGreaterThanOrEqual(4.5);
  });
  it("the default theme has no motif", () => expect(motifOf()).toBeUndefined());
  it("ids are unique, each has a name, and every colour survives a save and load", () => {
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
    for (const t of THEMES) {
      expect(TEXT.ko.calThemes[t.id] && TEXT.en.calThemes[t.id], t.id).toBeTruthy();
      if (t.bg) expect([parseHex(t.bg), parseHex(t.line!)]).toEqual([t.bg, t.line]);
    }
  });
});

describe("app.css palettes", () => {
  it("the calendar's light and dark palettes copy the window's own, so a custom fill reads the same in either scheme", () => {
    const root = vars(":root {");
    const darkRoot = vars(":root {", css.indexOf("@media (prefers-color-scheme: dark)"));
    const keys = ["--bg", "--text", "--muted", "--line", "--strong", "--accent", "--tone", "--accent-clear", "--sun", "--sat"];
    const pick = (o: Record<string, string>) => Object.fromEntries(keys.map((k) => [k, o[k]]));
    expect(vars(".tone-light >")).toEqual(pick(root));
    expect(vars(".tone-dark >")).toEqual(pick(darkRoot));
  });
});
