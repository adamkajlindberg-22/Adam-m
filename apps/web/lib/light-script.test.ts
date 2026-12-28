import { lightPhase } from "@ljuset/domain";
import { expect, it } from "vitest";
import { APPEARANCE_KEY, lightNow, lightScript } from "./light-script";

it("agrees with the domain package all year round", () => {
  const start = Date.UTC(2026, 11, 1);
  let differing = 0;
  let checked = 0;
  for (let t = start; t < start + 366 * 864e5; t += 17 * 60_000) {
    checked++;
    if (lightNow(t) !== lightPhase(new Date(t))) differing++;
  }
  // Only moments right at a border between two lights may differ.
  expect(differing / checked).toBeLessThan(0.002);
});

it("is plain script, ready to inline", () => {
  expect(() => new Function(lightScript)).not.toThrow();
  expect(lightScript).not.toMatch(/__name|import/);
});

it("lets a stored choice win over the time of day, and shrugs at anything else", () => {
  const worn = (kept: string | null) => {
    const dataset: { light?: string } = {};
    new Function("document", "localStorage", lightScript)({ documentElement: { dataset } }, { getItem: (k: string) => (k === APPEARANCE_KEY ? kept : null) });
    return dataset.light;
  };
  expect(worn("light")).toBe("day");
  expect(worn("dark")).toBe("night");
  expect(worn("purple")).toBe(worn(null));
  expect(worn(null)).toMatch(/^(dawn|day|dusk|night)$/);
});
