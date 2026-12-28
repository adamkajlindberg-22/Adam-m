import { monthlyCost, type MonthlyCost } from "./monthly-cost";
import type { LendingRules, SaleRules } from "./rates";
import { saleOf, type Sale, type SaleInput } from "./sale";

export interface ChangeInput {
  sale: Omit<SaleInput, "next">;
  /** The next home. */
  price: number;
  /** Money of one's own beside what the sale gives. */
  savings?: number;
  /** Whether the tax on the gain is to wait. */
  defer?: boolean;
  interestPercent: number;
  monthlyFee?: number;
  extras?: number[];
  operatingCost?: number;
  buyers?: number;
}
export interface Change {
  sale: Sale;
  /** What goes into the next home, and what is left over when it costs less than one has. */
  down: number;
  over: number;
  /** What is missing before the loan is within the ceiling. */
  short: number;
  cost: MonthlyCost;
}

/** From the home one has to the next one: what the sale leaves becomes the down payment. */
export function changeHome(input: ChangeInput, selling: SaleRules, lending: LendingRules): Change {
  const price = Math.max(0, input.price);
  const sale = saleOf({ ...input.sale, ...(input.defer ? { next: price } : {}) }, selling);
  const own = sale.left + Math.max(0, input.savings ?? 0);
  const down = Math.min(Math.max(0, own), price);
  const cost = monthlyCost({ price, downPayment: down, interestPercent: input.interestPercent, monthlyFee: input.monthlyFee, extras: input.extras, operatingCost: input.operatingCost, buyers: input.buyers }, lending);
  return { sale, down, over: Math.max(0, own - price), short: Math.max(0, cost.minimumDownPayment - own), cost };
}
