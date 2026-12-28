import { InputError } from "@ljuset/domain";
import { LONGEST_SHEET, LONGEST_WISH, NoModel, TEXT_PARTS, writeText, type Model, type TextPart } from "@ljuset/concierge";
import { aiState, spent } from "./ask";
import { claudeModel, costOf, hasModel, type Tokens } from "./claude";
import type { Db } from "./db";
import { loadForStaff } from "./people";

export interface AskedText {
  sheet: string;
  part: TextPart;
  wish?: string;
}
export function readAskedText(body: unknown): AskedText {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (typeof b.sheet !== "string" || !b.sheet.trim() || b.sheet.length > LONGEST_SHEET) throw new InputError("sheet");
  if (!TEXT_PARTS.includes(b.part as TextPart)) throw new InputError("part");
  if (b.wish !== undefined && (typeof b.wish !== "string" || b.wish.length > LONGEST_WISH)) throw new InputError("wish");
  return { sheet: b.sheet, part: b.part as TextPart, ...(b.wish ? { wish: b.wish as string } : {}) };
}

/** Whether there is a model and money left for it. Whoever works here has said yes to it by setting the budget. */
export async function writingState(db: Db, person: string, model = hasModel()) {
  return db.as("portal_studio", async (q) => {
    // The same right as for changing a home, asked of the database and not of the page.
    const [may] = await q<{ ok: boolean }>("select portal.staff_may('homes') as ok");
    if (!may?.ok) throw new InputError("staff");
    return aiState({ hasModel: model, monthly: (await loadForStaff(q)).rules.ai?.monthly, ...(await spent(q)), consent: true });
  }, person);
}

/** A draft for one of the texts. Costs are written down also when nothing came of it. */
export async function writeDraft(o: { db: Db; person: string; asked: AskedText; signal?: AbortSignal; model?: Model }): Promise<{ sv: string; en: string } | { why: "off" | "spent" }> {
  const { db, person, asked } = o;
  const used = (name: string, t: Tokens) =>
    db.as("portal_studio", (q) => q("insert into portal.ai_usage (user_id, kind, tokens, cost) values ($1, 'chat', $2::text::jsonb, $3::numeric)", [person, JSON.stringify({ model: name, for: "text", ...t }), costOf(name, t).toFixed(5)]), person).then(() => {});
  const model = o.model ?? claudeModel({ used, most: 8000 });
  const state = await writingState(db, person, !!model);
  if (!model || state !== "on") return { why: state === "spent" || state === "enough" ? "spent" : "off" };
  try {
    return (await writeText({ model, ...asked, signal: o.signal })) ?? { why: "off" };
  } catch (error) {
    if (error instanceof NoModel) return { why: "off" };
    throw error;
  }
}
