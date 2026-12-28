import type { HomeSummary } from "../portal/model";
import { monthlyCost, type MonthlyCost } from "./monthly-cost";
import type { LendingRules } from "./rates";

/** What the visitor counts with. The same figures hold for every home, so that they can be compared. */
export interface Numbers {
  /** In kronor. Left out, the down payment is the smallest that the rules allow. */
  down?: number;
  interest?: number;
  buyers?: number;
  /** A price of one's own for a home that has none, or for one that is being bid on. `own` belongs to no home. */
  prices: Record<string, number>;
  fee?: number;
  operating?: number;
  /** What the visitor wants a home to cost in a month. */
  month?: number;
}
export type Counted = Pick<HomeSummary, "id" | "price" | "monthlyFee" | "mandatoryExtras" | "operatingCost">;
/** The price that belongs to no home. */
export const OWN_PRICE = "own";

/** What a home costs with the visitor's own figures. Every page that shows a monthly cost asks here, so they never differ. */
export function costOfHome(home: Counted | undefined, n: Numbers, rules: LendingRules): { price: number; interest: number; down: number; cost: MonthlyCost } {
  const price = n.prices[home?.id ?? OWN_PRICE] ?? home?.price ?? 0;
  const least = Math.ceil(price * (1 - rules.maxLoanToValue) - 1e-6);
  const interest = n.interest ?? rules.usual.interest;
  const down = Math.min(n.down ?? least, price);
  const cost = monthlyCost(
    {
      price,
      downPayment: down,
      interestPercent: interest,
      monthlyFee: home ? home.monthlyFee : n.fee,
      extras: home?.mandatoryExtras.map((e) => e.monthly),
      operatingCost: home ? home.operatingCost : n.operating,
      buyers: n.buyers ?? 1,
    },
    rules,
  );
  return { price, interest, down, cost };
}
