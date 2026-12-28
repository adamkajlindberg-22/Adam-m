import { monthlyCost, type MonthlyCost } from "./monthly-cost";
import type { LendingRules } from "./rates";

export interface AffordInput {
  /** What the buyer puts in. */
  cash: number;
  /** What the home may cost in a month, before tax relief: interest, repayment, fee and running costs. */
  month: number;
  interestPercent: number;
  monthlyFee?: number;
  /** Per year. */
  operatingCost?: number;
  buyers?: number;
}
export interface Afford {
  /** The highest price that both the cash and the month allow, in whole thousands. */
  price: number;
  /** What each of them would allow by itself. */
  byCash: number;
  byMonth: number;
  cost: MonthlyCost;
}
const thousands = (v: number) => Math.floor(v / 1000 + 1e-6) * 1000;

/** The other way round: from what one has and wants to pay to the dearest home. It says nothing of what a bank will lend. */
export function affordable(input: AffordInput, rules: LendingRules): Afford {
  const cash = Math.max(0, input.cash);
  const left = input.month - (input.monthlyFee ?? 0) - (input.operatingCost ?? 0) / 12;
  const room = Math.max(0, left);
  // The more is borrowed of the price, the more is repaid. Each step has a largest loan of its own, and the largest of them all holds.
  const steps = [...rules.amortisation.map((s, i) => ({ rate: s.rate, upTo: rules.amortisation[i - 1]?.above ?? 1 })), { rate: 0, upTo: rules.amortisation.at(-1)?.above ?? 1 }];
  const loan = Math.max(
    ...steps.map(({ rate, upTo }) => {
      const yearly = Math.max(0, input.interestPercent) / 100 + rate;
      const byRoom = yearly > 0 ? (room * 12) / yearly : Infinity;
      const byStep = upTo < 1 ? (cash * upTo) / (1 - upTo) : Infinity;
      const most = Math.min(byRoom, byStep);
      return Number.isFinite(most) ? most : 0;
    }),
  );
  const byCash = thousands(cash / (1 - rules.maxLoanToValue));
  // When the fee alone is more than the month, no price will do, however much cash there is.
  const byMonth = left < 0 || input.month <= 0 ? 0 : thousands(cash + loan);
  const price = Math.min(byCash, byMonth);
  return { price, byCash, byMonth, cost: monthlyCost({ price, downPayment: Math.min(cash, price), interestPercent: input.interestPercent, monthlyFee: input.monthlyFee, operatingCost: input.operatingCost, buyers: input.buyers }, rules) };
}
