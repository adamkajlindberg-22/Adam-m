import { describe, expect, it } from "vitest";
import { lendingRulesOn, lightBlend, lightPhase, monthlyCost, startOfDay, sunDay, sunPosition, validateLead, zonedParts, zonedTime } from "../src/index";

const rules = lendingRulesOn("2026-12-27");

describe("monthly cost", () => {
  it("matches a hand calculated example", () => {
    // 3 000 000 kr, 450 000 kr down: loan 2 550 000 = 85 %. 3 % interest = 6 375 kr, 2 % amortisation = 4 250 kr.
    const c = monthlyCost({ price: 3_000_000, downPayment: 450_000, interestPercent: 3, monthlyFee: 4_000, extras: [269], operatingCost: 3_600 }, rules);
    expect(c).toMatchObject({ loan: 2_550_000, loanToValue: 0.85, withinLimit: true, interest: 6_375, amortisationRate: 0.02, amortisation: 4_250, fee: 4_269, operating: 300, minimumDownPayment: 300_000 });
    expect(c.total).toBeCloseTo(15_194, 6);
  });
  it("steps the amortisation exactly at 50 and 70 percent", () => {
    const rate = (down: number) => monthlyCost({ price: 1_000_000, downPayment: down, interestPercent: 0 }, rules).amortisationRate;
    expect([rate(299_999), rate(300_000), rate(499_999), rate(500_000), rate(1_000_000)]).toEqual([0.02, 0.01, 0.01, 0, 0]);
  });
  it("flags a loan above the limit and survives empty input", () => {
    expect(monthlyCost({ price: 1_000_000, downPayment: 99_999, interestPercent: 3 }, rules).withinLimit).toBe(false);
    expect(monthlyCost({ price: 1_000_000, downPayment: 100_000, interestPercent: 3 }, rules).withinLimit).toBe(true);
    expect(monthlyCost({ price: 0, downPayment: 0, interestPercent: 3 }, rules).total).toBe(0);
  });
  it("has no answer for a date without rules", () => {
    expect(() => lendingRulesOn("2020-01-01")).toThrow(RangeError);
  });
});

describe("light over Stockholm", () => {
  const minutes = (d: Date) => {
    const p = zonedParts(d);
    return p.hour * 60 + p.minute;
  };
  it("finds sunrise and sunset within three minutes of the almanac", () => {
    // Stockholm almanac: 2026-06-21 03:31-22:08, 2026-12-21 08:44-14:48.
    const june = sunDay(new Date("2026-06-21T12:00:00+02:00"));
    const december = sunDay(new Date("2026-12-21T12:00:00+01:00"));
    expect(Math.abs(minutes(june.sunrise!) - (3 * 60 + 31))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutes(june.sunset!) - (22 * 60 + 8))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutes(december.sunrise!) - (8 * 60 + 44))).toBeLessThanOrEqual(3);
    expect(Math.abs(minutes(december.sunset!) - (14 * 60 + 48))).toBeLessThanOrEqual(3);
  });
  it("places the noon sun in the south at the right height", () => {
    const noon = sunPosition(sunDay(new Date("2026-12-21T12:00:00+01:00")).noon);
    expect(noon.altitude).toBeCloseTo(90 - 59.33 - 23.44, 0);
    expect(noon.bearing).toBeCloseTo(180, 0);
  });
  it("names the four lights", () => {
    const at = (h: string) => lightPhase(new Date(`2026-12-27T${h}:00+01:00`));
    expect([at("03:00"), at("08:45"), at("12:00"), at("15:00"), at("20:00")]).toEqual(["night", "dawn", "day", "dusk", "night"]);
  });
  it("blends without jumps through a whole day", () => {
    const day = startOfDay(new Date("2026-03-20T12:00:00+01:00"));
    const weight = (d: Date) => {
      const b = lightBlend(d);
      const w: Record<string, number> = { night: 0, dawn: 0, day: 0, dusk: 0 };
      w[b.from]! += 1 - b.mix;
      w[b.to]! += b.mix;
      return w;
    };
    let last = weight(day);
    for (let m = 5; m < 1440; m += 5) {
      const now = weight(new Date(day.getTime() + m * 60_000));
      for (const k of Object.keys(now)) expect(Math.abs(now[k]! - last[k]!)).toBeLessThan(0.35);
      last = now;
    }
  });
  it("keeps Swedish time across the clock change", () => {
    expect(zonedTime(2026, 3, 28, 12 * 60).toISOString()).toBe("2026-03-28T11:00:00.000Z");
    expect(zonedTime(2026, 3, 29, 12 * 60).toISOString()).toBe("2026-03-29T10:00:00.000Z");
    expect(startOfDay(new Date("2026-10-25T20:00:00Z")).toISOString()).toBe("2026-10-24T22:00:00.000Z");
  });
});

describe("requests", () => {
  it("accepts an email address or a phone number in one field", () => {
    for (const contact of ["a@example.org", "070-123 45 67", "+46 70 123 45 67", "(08) 123 45 67"]) expect(validateLead({ name: "A", contact })).toEqual({});
  });
  it("tells a missing answer from a wrong one", () => {
    expect(validateLead({ name: " ", contact: "" })).toEqual({ name: "missing", contact: "missing" });
    expect(validateLead({ name: "A", contact: "inte en adress" })).toEqual({ contact: "invalid" });
  });
});
