import seed from "./rates.json" with { type: "json" };

export interface RateSource {
  publisher: string;
  title: string;
  url: string;
  /** When the source itself was dated. */
  published?: string;
  /** When someone last read the source and saw that this still stood there. */
  checkedAt: string;
}
/** Some figures were read from an interface for programs. A reader is sent to the page for people, where the title finds the table. */
export const pageOf = ({ url }: Pick<RateSource, "url">): string =>
  /^https:\/\/statistikdatabasen\.scb\.se\/api\//.test(url) ? "https://www.statistikdatabasen.scb.se/" : /^https:\/\/api\.kolada\.se\//.test(url) ? "https://www.kolada.se/" : url;
/** One figure from a rule, with the days it holds. A new rule is a new row and not new code. */
export interface Rate {
  key: string;
  value: number;
  unit: string;
  validFrom?: string;
  validTo?: string;
  source: RateSource;
}
export const RATES = seed as Rate[];

/** Adam's own rows go before the ones the portal came with. Among the rest the latest that has begun holds. */
export function rateOn(key: string, date: string, own: Rate[] = []): Rate {
  const holds = (r: Rate) => r.key === key && (r.validFrom ?? "") <= date && (!r.validTo || date <= r.validTo);
  const latest = (all: Rate[]) => all.filter(holds).sort((a, b) => (b.validFrom ?? "").localeCompare(a.validFrom ?? ""))[0];
  const rate = latest(own) ?? latest(RATES);
  if (!rate) throw new RangeError(`No ${key} for ${date}`);
  return rate;
}

export interface LendingRules {
  /** Largest loan as a share of the home's value when buying. */
  maxLoanToValue: number;
  /** Yearly amortisation of the whole loan, by loan-to-value. First match from the top applies. */
  amortisation: { above: number; rate: number }[];
  /** Tax relief on interest: the higher share up to the limit, and the lower above it. */
  relief: { high: number; low: number; limit: number };
  /** The day the rules on repayment began to hold. */
  from?: string;
  source: RateSource;
  reliefSource: RateSource;
  /** What households really paid for new loans, and for which month. A starting point that nobody made up. */
  usual: { interest: number; month: string; source: RateSource };
  /** What registering the title to a house costs, as a share of the price. */
  deed: { share: number; source: RateSource };
}
export function lendingRulesOn(date: string, own: Rate[] = []): LendingRules {
  const rate = (key: string) => rateOn(key, date, own);
  const usual = rate("average-mortgage-rate");
  return {
    maxLoanToValue: rate("loan-to-value-purchase").value,
    amortisation: [
      { above: 0.7, rate: rate("amortisation-above-70").value },
      { above: 0.5, rate: rate("amortisation-above-50").value },
    ],
    relief: { high: rate("interest-deduction-high").value, low: rate("interest-deduction-low").value, limit: rate("interest-deduction-limit").value },
    from: rate("amortisation-above-70").validFrom,
    source: rate("amortisation-above-70").source,
    reliefSource: rate("interest-deduction-high").source,
    usual: { interest: usual.value, month: usual.validFrom!.slice(0, 7), source: usual.source },
    deed: { share: rate("stamp-duty-share").value, source: rate("stamp-duty-share").source },
  };
}

export interface SaleRules {
  tax: number;
  lossShare: number;
  deferral: { most: number; least: number };
  /** Improvements count for the years when they came to at least this much. */
  leastImprovement: number;
  source: RateSource;
  deferralSource: RateSource;
}
export function saleRulesOn(date: string, own: Rate[] = []): SaleRules {
  const rate = (key: string) => rateOn(key, date, own);
  return {
    tax: rate("capital-gains-tax-rate").value,
    lossShare: rate("loss-deductible-share").value,
    deferral: { most: rate("deferral-max").value, least: rate("deferral-min-gain").value },
    leastImprovement: rate("improvement-yearly-minimum").value,
    source: rate("capital-gains-tax-rate").source,
    deferralSource: rate("deferral-max").source,
  };
}
