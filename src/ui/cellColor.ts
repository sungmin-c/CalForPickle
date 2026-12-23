// The calendar theme picked in Settings: the fill of the calendar and the lines round its cells.

/** Themes on offer, in display order; names are tr.calThemes. tests/cellColor.test.ts checks every text colour against each fill. */
export const THEMES: { id: string; bg?: string; line?: string }[] = [
  { id: "default" }, // the window's own colours
  { id: "white", bg: "#FFFFFF", line: "#D6D6D2" },
  { id: "cream", bg: "#FFF8E7", line: "#E2D3AC" },
  { id: "blossom", bg: "#FFF3F4", line: "#EBC8CE" },
  { id: "sprout", bg: "#F1F8EE", line: "#C3D6BC" },
  { id: "sky", bg: "#EFF6FD", line: "#BCD0E5" },
  { id: "ink", bg: "#1E1D1B", line: "#454240" },
  { id: "night", bg: "#141D2B", line: "#35465E" },
  { id: "forest", bg: "#15211B", line: "#36503F" },
];

/** "#RRGGBB" upper-case from six hex digits (# optional, any case); undefined for anything else. */
export function parseHex(v: string): string | undefined {
  const m = /^#?([0-9a-f]{6})$/i.exec(v.trim());
  return m ? `#${m[1].toUpperCase()}` : undefined;
}

// Relative luminance and contrast as WCAG 2 defines them.
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** Which palette (app.css .tone-light / .tone-dark) the calendar takes on this fill: the one whose text reads better on it.
 *  Compared against --text of each scheme (#1A1917 light, #ECEAE5 dark). */
export const cellTone = (fill: string): "light" | "dark" => (contrast(fill, "#ECEAE5") > contrast(fill, "#1A1917") ? "dark" : "light");
