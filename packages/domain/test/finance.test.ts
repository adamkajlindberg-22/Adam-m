import { describe, expect, it } from "vitest";
import { lendingRulesOn, monthlyCost, RATES, rateOn, saleOf, saleRulesOn, type Rate } from "../src/index";

const lending = lendingRulesOn("2026-12-28");
const sale = saleRulesOn("2026-12-28");

describe("rates", () => {
  it("say where they come from and when that was read", () => {
    for (const r of RATES) {
      expect(r.source.url, r.key).toMatch(/^https:\/\//);
      expect(r.source.checkedAt, r.key).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  });
  it("change with the day and not with the code", () => {
    expect(() => rateOn("loan-to-value-purchase", "2026-03-31")).toThrow(RangeError);
    expect(rateOn("loan-to-value-purchase", "2026-04-01").value).toBe(0.9);
    const own: Rate[] = [{ key: "loan-to-value-purchase", value: 0.85, unit: "share", validFrom: "2027-07-01", source: RATES[0]!.source }];
    expect([lendingRulesOn("2027-06-30", own).maxLoanToValue, lendingRulesOn("2027-07-01", own).maxLoanToValue]).toEqual([0.9, 0.85]);
  });
});

describe("tax relief on interest", () => {
  it("gives 30 percent up to 100 000 kr a year and 21 above, for each buyer", () => {
    // 4 000 000 kr at 5 % = 200 000 kr a year. One: 30 000 + 21 000 = 51 000. Two: 60 000. Per month 4 250 and 5 000.
    const one = monthlyCost({ price: 5_000_000, downPayment: 1_000_000, interestPercent: 5 }, lending);
    const two = monthlyCost({ price: 5_000_000, downPayment: 1_000_000, interestPercent: 5, buyers: 2 }, lending);
    expect([one.relief, two.relief]).toEqual([4_250, 5_000]);
  });
});

describe("selling", () => {
  it("matches the example Skatteverket gives: a gain of 150 000 kr costs 33 000 kr", () => {
    expect(saleOf({ sold: 1_150_000, costs: 0, bought: 1_000_000, improvements: 0 }, sale)).toMatchObject({ gain: 150_000, tax: 33_000 });
  });
  it("matches a hand calculated sale with costs, improvements and a loan", () => {
    // 4 200 000 - 75 000 - 2 900 000 - 125 000 = 1 100 000. 22 % = 242 000. 4 125 000 - 1 800 000 - 242 000 = 2 083 000.
    const s = saleOf({ sold: 4_200_000, costs: 75_000, bought: 2_900_000, improvements: 125_000, loan: 1_800_000 }, sale);
    expect(s).toEqual({ gain: 1_100_000, deductibleLoss: 0, tax: 242_000, left: 2_083_000 });
  });
  it("lets half of a loss be deducted", () => {
    expect(saleOf({ sold: 2_000_000, costs: 50_000, bought: 2_150_000, improvements: 0 }, sale)).toMatchObject({ gain: -200_000, deductibleLoss: 100_000, tax: 0 });
  });
  it("puts off the whole gain for a dearer home and a part of it for a cheaper", () => {
    // Skatteverket: gain 1 600 000, new home 3 500 000, sold for 4 000 000 gives 1 400 000. The rest, 200 000, costs 44 000.
    expect(saleOf({ sold: 4_000_000, costs: 0, bought: 2_400_000, improvements: 0, next: 3_500_000 }, sale).deferral).toEqual({ gain: 1_400_000, taxNow: 44_000 });
    expect(saleOf({ sold: 4_000_000, costs: 0, bought: 2_400_000, improvements: 0, next: 5_000_000 }, sale).deferral).toEqual({ gain: 1_600_000, taxNow: 0 });
  });
  it("keeps to the ceiling for the seller's own share, and to the smallest amount", () => {
    expect(saleOf({ sold: 9_000_000, costs: 0, bought: 1_000_000, improvements: 0, next: 9_000_000 }, sale).deferral!.gain).toBe(3_000_000);
    expect(saleOf({ sold: 9_000_000, costs: 0, bought: 1_000_000, improvements: 0, next: 9_000_000, share: 0.5 }, sale).deferral!.gain).toBe(1_500_000);
    expect(saleOf({ sold: 2_049_999, costs: 0, bought: 2_000_000, improvements: 0, next: 3_000_000 }, sale).deferral).toBeUndefined();
  });
  it("taxes an earlier deferral again", () => {
    expect(saleOf({ sold: 3_000_000, costs: 0, bought: 3_000_000, improvements: 0, earlierDeferral: 500_000 }, sale).tax).toBe(110_000);
  });
});
