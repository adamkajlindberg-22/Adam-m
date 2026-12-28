/** One source for colour, type and motion. The web turns it into CSS variables, the app reads it directly. */
export const palette = {
  djupgran: "#10201C",
  vinterdis: "#E6ECEE",
  skargard: "#2F4A5C",
  furu: "#C79A6B",
  tegelglod: "#9E4430",
} as const;

export type Light = "dawn" | "day" | "dusk" | "night";

export interface Theme {
  scheme: "light" | "dark";
  ground: string;
  /** One step from the ground, for fields and quiet panels. */
  raised: string;
  ink: string;
  inkSoft: string;
  line: string;
  /** Fine lines and small marks. Never body text on a light ground. */
  accent: string;
  action: string;
  actionHover: string;
  onAction: string;
  error: string;
  map: { land: string; forest: string; water: string; road: string; building: string };
}

const action = { action: palette.tegelglod, actionHover: "#863725", onAction: "#FFFFFF" };

export const themes: Record<Light, Theme> = {
  dawn: {
    scheme: "light",
    ground: "#D3DCE2",
    raised: "#E1E8EC",
    ink: palette.djupgran,
    inkSoft: "#3B4B4C",
    line: "#10201C38",
    accent: "#9A6C3E",
    ...action,
    error: "#8A2F1C",
    map: { land: "#D9E0E3", forest: "#C2CECC", water: "#A9BECB", road: "#F4F7F8", building: "#F1E6DB" },
  },
  day: {
    scheme: "light",
    ground: palette.vinterdis,
    raised: "#F4F7F8",
    ink: palette.djupgran,
    inkSoft: "#435350",
    line: "#10201C33",
    accent: "#9A6C3E",
    ...action,
    error: "#8A2F1C",
    map: { land: "#E6ECEE", forest: "#CDD9D3", water: "#B5CBD6", road: "#FFFFFF", building: "#F8F9F9" },
  },
  dusk: {
    scheme: "dark",
    ground: palette.skargard,
    raised: "#3A586C",
    ink: "#F1F5F6",
    inkSoft: "#CBD7DD",
    line: "#E6ECEE40",
    accent: "#E0B78B",
    ...action,
    error: "#FFC9B8",
    map: { land: "#38546A", forest: "#2C4A55", water: "#1F3443", road: "#5B7789", building: "#C79A6B" },
  },
  night: {
    scheme: "dark",
    ground: palette.djupgran,
    raised: "#1A2F2A",
    ink: palette.vinterdis,
    inkSoft: "#AFBDB9",
    line: "#E6ECEE33",
    accent: palette.furu,
    ...action,
    error: "#FFBBA6",
    map: { land: "#172C27", forest: "#122520", water: "#0A1614", road: "#2F4A43", building: "#C79A6B" },
  },
};

export const fonts = {
  display: "Instrument Serif",
  text: "Instrument Sans Variable",
} as const;

export const motion = {
  /** Tools answer at once. */
  quick: 180,
  tool: 240,
  /** Storytelling takes its time. */
  scene: 700,
  slow: 900,
  ease: [0.22, 0.8, 0.24, 1],
} as const;

export const space = [0, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192] as const;

const cssVars = (t: Theme) =>
  [
    `color-scheme:${t.scheme}`,
    `--ground:${t.ground}`,
    `--raised:${t.raised}`,
    `--ink:${t.ink}`,
    `--ink-soft:${t.inkSoft}`,
    `--line:${t.line}`,
    `--accent:${t.accent}`,
    `--action:${t.action}`,
    `--action-hover:${t.actionHover}`,
    `--on-action:${t.onAction}`,
    `--error:${t.error}`,
  ].join(";");

/** `[data-light]` works on the page and on any part of it, so one section can stay dark while the rest follows the day. */
export function themeCss(): string {
  const lights = (Object.keys(themes) as Light[]).map((k) => `[data-light="${k}"]{${cssVars(themes[k])}}`).join("");
  return (
    `:root{${cssVars(themes.day)};--furu:${palette.furu};--djupgran:${palette.djupgran};--vinterdis:${palette.vinterdis};--skargard:${palette.skargard};` +
    `--quick:${motion.quick}ms;--tool:${motion.tool}ms;--scene:${motion.scene}ms;--slow:${motion.slow}ms;--ease:cubic-bezier(${motion.ease.join(",")})}` +
    lights +
    // Paper is always white with dark ink, whatever the screen wears.
    `@media print{:root,[data-light]{${cssVars(themes.day)};--ground:#fff;--raised:#fff}}`
  );
}
