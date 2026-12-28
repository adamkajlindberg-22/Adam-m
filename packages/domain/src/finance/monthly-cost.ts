import type { LendingRules } from "./rates";

export interface MonthlyCostInput {
  price: number;
  downPayment: number;
  /** Yearly interest in percent, as the visitor typed it. */
  interestPercent: number;
  monthlyFee?: number;
  extras?: number[];
  /** Per year, as the listing states it. */
  operatingCost?: number;
  /** How many share the loan. Each has a limit of their own for the higher tax relief. */
  buyers?: number;
}

/** All amounts per month, except those about the loan itself. */
export interface MonthlyCost {
  loan: number;
  loanToValue: number;
  withinLimit: boolean;
  minimumDownPayment: number;
  interest: number;
  amortisationRate: number;
  amortisation: number;
  fee: number;
  operating: number;
  total: number;
  /** What comes back in tax for the interest, if the buyers have tax to pay and no other income from capital. */
  relief: number;
}

export function monthlyCost(input: MonthlyCostInput, rules: LendingRules): MonthlyCost {
  const price = Math.max(0, input.price);
  const loan = Math.max(0, price - Math.max(0, input.downPayment));
  const loanToValue = price > 0 ? loan / price : 0;
  const amortisationRate = rules.amortisation.find((step) => loanToValue > step.above + 1e-9)?.rate ?? 0;
  const yearly = (loan * Math.max(0, input.interestPercent)) / 100;
  const interest = yearly / 12;
  const amortisation = (loan * amortisationRate) / 12;
  const fee = (input.monthlyFee ?? 0) + (input.extras ?? []).reduce((a, b) => a + b, 0);
  const operating = (input.operatingCost ?? 0) / 12;
  const limit = rules.relief.limit * Math.max(1, input.buyers ?? 1);
  return {
    loan,
    loanToValue,
    withinLimit: loanToValue <= rules.maxLoanToValue + 1e-9,
    minimumDownPayment: Math.ceil(price * (1 - rules.maxLoanToValue) - 1e-6),
    interest,
    amortisationRate,
    amortisation,
    fee,
    operating,
    total: interest + amortisation + fee + operating,
    relief: (Math.min(yearly, limit) * rules.relief.high + Math.max(0, yearly - limit) * rules.relief.low) / 12,
  };
}
