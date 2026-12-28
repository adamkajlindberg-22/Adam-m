import type { Rate, RateSource } from "../finance/rates";

export const TOPICS = ["association", "loan", "tax", "process", "building", "market", "transport", "school", "crime", "events", "area"] as const;
export type Topic = (typeof TOPICS)[number];
export type Both<T = string> = { sv: T; en: T };

/** One thing the portal knows, in its own words, with the page that says so. */
export interface Entry {
  id: string;
  topic: Topic;
  title: Both;
  answer: Both;
  detail: Both;
  /** Ways people ask about it. Only used to find it. */
  questions: Both<string[]>;
  /** A page that anyone can read, or nothing when it is Adam who says it. */
  source?: RateSource;
  more?: RateSource[];
  validFrom?: string;
  checkEveryDays: number;
}

/** What Adam has put on top: entries of his own, entries he has taken away, new rates and his words about the areas. */
export interface KnowledgeLayer {
  entries: Entry[];
  hidden: string[];
  rates: Rate[];
  areas: Record<string, Both>;
}
export const emptyLayer = (): KnowledgeLayer => ({ entries: [], hidden: [], rates: [], areas: {} });

