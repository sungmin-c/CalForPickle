// The calendar theme picked in Settings: the fill of the calendar, the lines round its cells and the motif drawn behind them.

const line = (d: string, w = 1.6) => `<path fill="none" stroke="#000" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const turned = (n: number, s: string) => Array.from({ length: n }, (_, i) => `<g transform="rotate(${(360 / n) * i} 12 12)">${s}</g>`).join("");
/** What each theme's name shows, on a 24 x 24 box. Only the shape counts: app.css uses it as a mask over the theme's line colour. */
const SHAPES = {
  snow: turned(6, line("M12 12V2M9.5 3.5L12 6L14.5 3.5", 1.3)),
  cream: `<path d="M6 8.5A6 6 0 0 1 18 8.5C19.6 9 19.4 11.3 17.7 11.3H6.3C4.6 11.3 4.4 9 6 8.5ZM7 12.6H17L12 23.5Z"/>`,
  blossom: turned(5, `<path d="M12 11C8 8.5 7.8 4 10.4 1.5L12 3.3L13.6 1.5C16.2 4 16 8.5 12 11Z"/>`),
  sprout: line("M12 22V12") + `<path d="M12 13C12 7 8 4 2 4C2 10 6 13 12 13ZM12.5 10.5C12.5 6 16 3 22 3C22 8.5 18 10.5 12.5 10.5Z"/>`,
  cloud: `<path d="M6.5 19A4.5 4.5 0 0 1 6 10.1A6 6 0 0 1 17.4 9A5 5 0 0 1 17.5 19Z"/>`,
  bamboo: `<path d="M12 3C14.5 8 14 14 11.5 21C9.5 14 9.5 8 12 3ZM10 4C9 9 6 13 1 16C2 11 5 6.5 10 4ZM14 4C19 6.5 22 11 23 16C18 13 15 9 14 4Z"/>`,
  moonlitSea: `<path d="M14 1.5A5.5 5.5 0 1 0 18.5 9A4.8 4.8 0 0 1 14 1.5Z"/>` + line("M1 16Q4 13 7 16T13 16T19 16T23 15M4 21Q7 18 10 21T16 21T21 20.5"),
  fir: `<path d="M12 1L17 8H14.5L19 14H15.5L21 20H13.2V23H10.8V20H3L8.5 14H5L9.5 8H7Z"/>`,
};
const TILE = 180;
/** The wallpaper tile of a shape as a CSS url(): the shape four times, in different sizes and off any grid. */
export const motifUrl = (shape: string) => {
  const spots = [[12, 14, 1.5], [104, 34, 1], [48, 98, 1.1], [122, 112, 1.7]];
  const g = spots.map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})">${shape}</g>`).join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${TILE}" height="${TILE}">${g}</svg>`)}")`;
};
/** Strength of the motif: the most line colour that keeps every text colour at 4.5:1 over it (tests/cellColor.test.ts). */
export const MOTIF = 0.65;
/** Themes are saved as their two colours, so the motif is found by them. */
export const motifOf = (bg?: string, line?: string) => THEMES.find((t) => t.bg && t.bg === bg && t.line === line)?.motif;

/** Themes on offer, in display order; names are tr.calThemes. tests/cellColor.test.ts checks every text colour against each fill. */
export const THEMES: { id: string; bg?: string; line?: string; motif?: string }[] = [
  { id: "default" }, // the window's own colours
  { id: "white", bg: "#FFFFFF", line: "#D6D6D2", motif: SHAPES.snow },
  { id: "cream", bg: "#FFF8E7", line: "#E2D3AC", motif: SHAPES.cream },
  { id: "blossom", bg: "#FFF3F4", line: "#EBC8CE", motif: SHAPES.blossom },
  { id: "sprout", bg: "#F1F8EE", line: "#C3D6BC", motif: SHAPES.sprout },
  { id: "sky", bg: "#EFF6FD", line: "#BCD0E5", motif: SHAPES.cloud },
  { id: "ink", bg: "#1E1D1B", line: "#454240", motif: SHAPES.bamboo },
  { id: "night", bg: "#141D2B", line: "#35465E", motif: SHAPES.moonlitSea },
  { id: "forest", bg: "#15211B", line: "#36503F", motif: SHAPES.fir },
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
