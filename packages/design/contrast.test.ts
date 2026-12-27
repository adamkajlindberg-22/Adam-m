import { describe, expect, it } from "vitest";
import { themes } from "./src/index";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe.each(Object.entries(themes))("contrast in %s", (_, t) => {
  it.each(["ground", "raised"] as const)("text reads on %s", (bg) => {
    for (const fg of ["ink", "inkSoft", "error"] as const) expect(ratio(t[fg], t[bg]), fg).toBeGreaterThanOrEqual(4.5);
  });
  it("lines, marks and buttons are visible", () => {
    expect(ratio(t.accent, t.ground)).toBeGreaterThanOrEqual(3);
    expect(ratio(t.onAction, t.action)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t.onAction, t.actionHover)).toBeGreaterThanOrEqual(4.5);
  });
});
