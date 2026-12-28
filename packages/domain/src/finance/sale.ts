import type { SaleRules } from "./rates";

export interface SaleInput {
  sold: number;
  /** Agent's fee and other costs that may be deducted. */
  costs: number;
  bought: number;
  improvements: number;
  /** Extra payments to the association that went to its loans or building. */
  contributions?: number;
  /** A deferral from an earlier home, which is taxed again now. */
  earlierDeferral?: number;
  /** What is left of the seller's own loan. */
  loan?: number;
  /** The seller's share of the home. */
  share?: number;
  /** The price of the next home, if tax is to be put off. */
  next?: number;
}
export interface Sale {
  /** Below zero when the home is sold at a loss. */
  gain: number;
  /** The part of a loss that may be deducted. */
  deductibleLoss: number;
  /** Tax without any deferral. */
  tax: number;
  /** The gain that can wait, and the tax to pay now when it does. Absent when it is too small to be put off. */
  deferral?: { gain: number; taxNow: number };
  /** In hand when costs, loan and tax are paid. */
  left: number;
}

/** A private home in Sweden. Everything counts for the seller's own share, as the tax return does. */
export function saleOf(input: SaleInput, rules: SaleRules): Sale {
  const share = Math.min(1, Math.max(0, input.share ?? 1));
  const own = (n = 0) => Math.max(0, n) * share;
  const net = own(input.sold) - own(input.costs);
  const gain = net - own(input.bought) - own(input.improvements) - own(input.contributions) + Math.max(0, input.earlierDeferral ?? 0);
  const tax = Math.max(0, gain) * rules.tax;
  const next = own(input.next);
  // A cheaper home lets only a part of the gain wait: the gain times the new price over what the old one gave.
  const waits = next > 0 && net > 0 ? Math.min(gain * Math.min(1, next / net), rules.deferral.most * share) : 0;
  const deferral = waits >= rules.deferral.least ? { gain: waits, taxNow: (gain - waits) * rules.tax } : undefined;
  return {
    gain,
    deductibleLoss: Math.max(0, -gain) * rules.lossShare,
    tax,
    ...(deferral ? { deferral } : {}),
    left: net - Math.max(0, input.loan ?? 0) - (deferral?.taxNow ?? tax),
  };
}
