/** A rule with its validity, so a new rule is a new row and not new code. Moves to `rate_tables` in stage 2. */
export interface LendingRules {
  validFrom: string;
  validTo?: string;
  /** Largest loan as a share of the home's value when buying. */
  maxLoanToValue: number;
  /** Yearly amortisation of the whole loan, by loan-to-value. First match from the top applies. */
  amortisation: { above: number; rate: number }[];
  source: { name: string; url: string; checkedAt: string };
}

export const LENDING_RULES: LendingRules[] = [
  {
    validFrom: "2026-04-01",
    maxLoanToValue: 0.9,
    amortisation: [
      { above: 0.7, rate: 0.02 },
      { above: 0.5, rate: 0.01 },
    ],
    source: {
      name: "Konsumenternas Bank- och finansbyrå",
      url: "https://www.konsumenternas.se/arkiv---nyheter-bloggar-och-poddar/nyheter/2026/mars/nya-amorteringsregler/",
      checkedAt: "2026-12-27",
    },
  },
];

export function lendingRulesOn(date: string, table = LENDING_RULES): LendingRules {
  const rule = table.find((r) => r.validFrom <= date && (!r.validTo || date <= r.validTo));
  if (!rule) throw new RangeError(`No lending rules for ${date}`);
  return rule;
}
