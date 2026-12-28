import type { AreaKey, Both, DocumentPage, Entry, Home, ListingDocument, Picture, Rate } from "@ljuset/domain";
import type { Locale } from "@ljuset/i18n";

/**
 * All that one reader may be answered from. It is filled with what the database lets this person read and nothing else,
 * so a seller's lowest price or someone else's question cannot come out: it is never in here.
 */
export interface Shelf {
  locale: Locale;
  today: string;
  homes: Home[];
  /** When the listings were last read from Mäklarringen. */
  readAt?: string;
  /** The home whose page the question was asked on. */
  here?: string;
  agent?: { name: string; phone?: string; email?: string };
  entries: Entry[];
  rates: Rate[];
  areaWords: Partial<Record<AreaKey, Both>>;
  /** The pages of a document that this person may open. Read only when they are needed. */
  pagesOf(document: ListingDocument, home: Home): Promise<DocumentPage[]>;
}

/** Where something stands. */
export interface Cite {
  kind: "home" | "document" | "page" | "area" | "calculation" | "agent";
  title: string;
  publisher?: string;
  url?: string;
  /** Page of the file. */
  page?: number;
  /** The day the source is from, or was last read. */
  date?: string;
  scanned?: boolean;
  listingId?: string;
  documentId?: string;
  /** For the tests and for grading: which piece of the knowledge base this is. */
  ref: string;
}

/** What to do after the answer. The code picks it, never the model. */
export type Next =
  | { do: "calculator"; slug?: string }
  | { do: "sale" }
  | { do: "home"; slug: string; section?: "association" | "viewing" | "money" | "house" }
  | { do: "area"; area: AreaKey }
  | { do: "compare"; slugs: string[] }
  | { do: "homes" }
  | { do: "ask-adam"; listingId?: string };

/** Something alive in the answer. */
export type Part =
  | { kind: "cost"; slug?: string; price: number; down: number; interest: number; total: number; parts: { interest: number; amortisation: number; fee: number; operating: number } }
  | { kind: "near"; slug: string; places: { name: string; km: number; of: "school" | "train" | "boat" }[] }
  | { kind: "picture"; slug: string; picture: Picture; label: string }
  | { kind: "homes"; slugs: string[] }
  /** Questions the portal can answer that lie close to the one it could not. Pressing one asks it. */
  | { kind: "topics"; questions: string[] }
  | { kind: "association"; slug: string; year: number; figures: { feePerArea?: number; debtPerArea?: number; savingPerArea?: number; interestSensitivity?: number } };

/** A piece of knowledge with its source, found by code. */
export interface Evidence {
  source: Cite;
  also?: Cite[];
  /** All of it, for the model to read. */
  text: string;
  /** A ready answer in the reader's language, for when no model is asked. */
  say: string;
  detail?: string;
  next?: Next;
  part?: Part;
  /** Says that something is not known. Never a reason to guess. */
  missing?: boolean;
  /** Speaks of the same thing, but may not be the answer. The reader is told so. */
  near?: boolean;
}

export interface Turn {
  question: string;
  answer: string;
  /** The home that the turn was about. */
  listingId?: string;
}

export interface Answer {
  text: string;
  sources: Cite[][];
  parts: Part[];
  next?: Next;
  /** `ai` wrote the words itself. `sources` are the sources' own words, put together by code. */
  by: "ai" | "sources";
  listingId?: string;
  /** A sentence was taken away because its figure stood in no source. */
  withheld?: number;
}
export type Event = { type: "looking"; at: string } | { type: "text"; text: string } | { type: "done"; answer: Answer };

export interface ToolSpec {
  name: string;
  description: string;
  input: { type: "object"; properties: Record<string, object>; required?: string[]; additionalProperties: false };
}
/** Whatever writes the words. It gets the instructions, the talk so far and the tools, and gives back text as it comes. */
export interface Model {
  write(o: {
    system: string;
    talk: { role: "user" | "assistant"; content: string }[];
    tools: ToolSpec[];
    run(name: string, input: unknown): Promise<string>;
    onText(delta: string): void;
    signal?: AbortSignal;
  }): Promise<void>;
}
/** No model may be asked right now: none is set up, the budget is spent, or it does not answer. */
export class NoModel extends Error {
  override name = "NoModel";
}
