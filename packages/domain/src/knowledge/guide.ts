import type { RateSource } from "../finance/rates";
import type { Both, Entry } from "./types";

/** The way through a purchase and a sale. Every step rests on entries that name their source, and says nothing of the law beside them. */
const WAYS = {
  buy: [
    ["money", ["kvar-att-leva-pa", "lanelofte", "bolanetak", "amortering"]],
    ["see", ["undersoka-bostadsratt-fel", "boarea-och-biarea"]],
    ["association", ["granska-bostadsrattsforeningen", "lasa-arsredovisningen", "fragor-till-styrelsen"]],
    ["bid", ["maklaren-i-budgivningen", "budgivning-ej-bindande", "saljaren-valjer-kopare"]],
    ["contract", ["medlemskap-bostadsrattsforening", "handpenning"]],
    ["move", ["pantsatt-bostadsratt-tilltrade", "overlatelse-och-pantsattningsavgift", "budgivningslista"]],
    ["after", ["fel-i-bostadsratt", "ranteavdrag"]],
  ],
  sell: [
    ["value", ["scb-medelpris-tolkning"]],
    ["prepare", ["energideklaration-vid-forsaljning", "forbattringsutgifter-avdrag"]],
    ["show", []],
    ["offers", ["maklaren-i-budgivningen", "saljaren-valjer-kopare"]],
    ["agree", ["handpenning", "budgivningslista"]],
    ["tax", ["vinstskatt-bostadsforsaljning", "forsaljningsutgifter-avdrag", "uppskov-belopp-och-villkor", "uppskov-tidsfrister", "deklarera-bostadsforsaljning"]],
  ],
} as const satisfies Record<string, readonly (readonly [string, readonly string[]])[]>;

export type Way = keyof typeof WAYS;
export type StepId = (typeof WAYS)[Way][number][0];
export interface GuideFact {
  id: string;
  title: Both;
  answer: Both;
  detail: Both;
  source?: RateSource;
}
export type Guide = Record<Way, { id: StepId; facts: GuideFact[] }[]>;

/** The guide with what the portal knows today. What Adam has taken away from the knowledge is gone from here too. */
export function guideOf(entries: Entry[]): Guide {
  const by = new Map(entries.map((e) => [e.id, e]));
  const way = (w: Way) =>
    WAYS[w].map(([id, facts]) => ({
      id,
      facts: facts.flatMap((f) => {
        const e = by.get(f);
        return e ? [{ id: e.id, title: e.title, answer: e.answer, detail: e.detail, ...(e.source ? { source: e.source } : {}) }] : [];
      }),
    }));
  return { buy: way("buy"), sell: way("sell") };
}
