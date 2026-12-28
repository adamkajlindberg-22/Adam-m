import { describe, expect, it } from "vitest";
import { affordable, changeHome, lendingRulesOn, monthlyCost, RATES, rateOn, saleOf, saleRulesOn, type Rate } from "../src/index";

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

describe("what one can afford", () => {
  it("stops at the month when the cash would reach further", () => {
    // 20 000 - 4 000 - 500 leaves 15 500 a month, 186 000 a year. At 3 % interest and 2 % repayment that carries 3 720 000.
    const a = affordable({ cash: 500_000, month: 20_000, interestPercent: 3, monthlyFee: 4_000, operatingCost: 6_000 }, lending);
    expect([a.price, a.byCash, a.byMonth]).toEqual([4_220_000, 5_000_000, 4_220_000]);
    expect(a.cost.total).toBeCloseTo(20_000, 6);
  });
  it("stops at the cash when the month would reach further", () => {
    const a = affordable({ cash: 200_000, month: 20_000, interestPercent: 3 }, lending);
    expect([a.price, a.byCash]).toEqual([2_000_000, 2_000_000]);
    expect(a.byMonth).toBeGreaterThan(a.byCash);
    expect(a.cost.withinLimit).toBe(true);
  });
  it("uses the lower repayment as far as it holds", () => {
    // With 1 000 000 in cash the loan may be 2 333 333 before it passes 70 %. At 3 % + 1 % that costs 7 778 a month, within 8 000.
    // At 3 % + 2 % the month carries only 1 920 000, so the step at 70 % is where it stops.
    const a = affordable({ cash: 1_000_000, month: 8_000, interestPercent: 3 }, lending);
    expect(a.price).toBe(3_333_000);
    expect(a.cost.amortisationRate).toBe(0.01);
  });
  it("never gives a price that costs more than the month, and no higher price would do", () => {
    for (const cash of [150_000, 700_000, 1_400_000, 3_000_000])
      for (const month of [6_000, 9_500, 14_000, 27_000])
        for (const interestPercent of [0, 1.5, 2.86, 6]) {
          const a = affordable({ cash, month, interestPercent, monthlyFee: 3_500 }, lending);
          expect(a.cost.total).toBeLessThanOrEqual(month + 1e-6);
          expect(a.cost.withinLimit).toBe(true);
          const next = monthlyCost({ price: a.price + 2_000, downPayment: cash, interestPercent, monthlyFee: 3_500 }, lending);
          expect(next.total > month || !next.withinLimit || interestPercent === 0, JSON.stringify({ cash, month, interestPercent, price: a.price })).toBe(true);
        }
  });
  it("gives nothing when the fee takes the whole month", () => {
    expect(affordable({ cash: 0, month: 4_000, interestPercent: 3, monthlyFee: 5_000 }, lending).price).toBe(0);
    expect(affordable({ cash: 2_000_000, month: 4_000, interestPercent: 3, monthlyFee: 5_000 }, lending).price).toBe(0);
  });
});

describe("changing homes", () => {
  const home = { sold: 4_200_000, costs: 75_000, bought: 2_900_000, improvements: 125_000, loan: 1_800_000 };
  it("puts what the sale leaves into the next home", () => {
    // The sale leaves 2 083 000 (worked out above). With 100 000 saved the loan is 2 817 000 of 5 000 000, 56 %, so 1 % is repaid.
    const c = changeHome({ sale: home, price: 5_000_000, savings: 100_000, interestPercent: 3, monthlyFee: 5_000 }, sale, lending);
    expect([c.down, c.over, c.short, c.cost.loan]).toEqual([2_183_000, 0, 0, 2_817_000]);
    expect(c.cost.total).toBeCloseTo(7_042.5 + 2_347.5 + 5_000, 6);
  });
  it("keeps the tax in the down payment when it waits", () => {
    const c = changeHome({ sale: home, price: 5_000_000, savings: 100_000, defer: true, interestPercent: 3 }, sale, lending);
    expect([c.sale.deferral!.taxNow, c.down]).toEqual([0, 2_425_000]);
  });
  it("says what is left over, and what is missing", () => {
    expect(changeHome({ sale: home, price: 2_000_000, interestPercent: 3 }, sale, lending)).toMatchObject({ down: 2_000_000, over: 83_000, short: 0, cost: { loan: 0, interest: 0 } });
    // Sold for less than the loan: 1 700 000 - 1 800 000 leaves -100 000, and 10 % of 2 000 000 is needed as well.
    expect(changeHome({ sale: { sold: 1_700_000, costs: 0, bought: 1_900_000, improvements: 0, loan: 1_800_000 }, price: 2_000_000, interestPercent: 3 }, sale, lending)).toMatchObject({ down: 0, short: 300_000 });
  });
});
