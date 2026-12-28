import Anthropic from "@anthropic-ai/sdk";
import type { BetaMessageParam, BetaTool, BetaToolResultBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { NoModel, type Model } from "@ljuset/concierge";

export interface Tokens {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}
/** Dollars for a million tokens, as the price list said on `CHECKED`. A model that is not here is not used, since its cost could not be counted. */
export const PRICES: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
};
export const PRICES_CHECKED = "2026-12-10";
const DEFAULT_MODEL = "claude-opus-5-6";
/** Rounds of looking things up in one answer. The sources are already in the question, so most need none. */
const ROUNDS = 4;

/** A cautious rate for the dollar, so that the ceiling is met too early rather than too late. */
const kronorPerDollar = () => Number(process.env.USD_SEK) || 11;
export const costOf = (model: string, t: Tokens) => {
  const p = PRICES[model]!;
  return ((t.input * p.input + t.output * p.output + t.cacheRead * p.cacheRead + t.cacheWrite * p.cacheWrite) / 1e6) * kronorPerDollar();
};

export interface ClaudeOptions {
  /** Told after every call, also one that was broken off, since those cost as well. */
  used(model: string, tokens: Tokens): Promise<void> | void;
  client?: Pick<Anthropic, "beta">;
  /** Room for the answer and the thinking before it. */
  most?: number;
}
export const modelName = () => process.env.CONCIERGE_MODEL || DEFAULT_MODEL;
export const hasModel = () => !!process.env.CONCIERGE_API_KEY;
/** Nothing without a key. The portal then answers with the sources' own words. */
export function claudeModel({ used, client, most = 3000 }: ClaudeOptions): Model | undefined {
  const key = process.env.CONCIERGE_API_KEY;
  const model = modelName();
  if (!client && !key) return undefined;
  if (!PRICES[model]) throw new Error(`No price is known for the model ${model}`);
  // The key has a name of its own and the address is fixed, so nothing else in the environment is ever used by mistake.
  const api = client ?? new Anthropic({ apiKey: key, authToken: null, baseURL: "https://api.anthropic.com", maxRetries: 1, timeout: 60_000 });

  return {
    async write({ system, talk, tools, run, onText, signal }) {
      const messages: BetaMessageParam[] = talk.map(({ role, content }) => ({ role, content }));
      const specs: BetaTool[] = tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input, eager_input_streaming: true }));
      const allowed = new Map(tools.map((t) => [t.name, t]));
      for (let round = 0; ; round++) {
        let counted = false;
        const count = async (u?: { input_tokens: number; output_tokens: number; cache_read_input_tokens: number | null; cache_creation_input_tokens: number | null }) => {
          if (!u || counted) return;
          counted = true;
          await used(model, { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 });
        };
        const stream = api.beta.messages.stream(
          {
            model,
            max_tokens: most,
            // Instructions and tools are the same for everyone, so they are read from the cache.
            system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
            messages,
            tools: specs,
            ...(round >= ROUNDS ? { tool_choice: { type: "none" as const } } : {}),
            output_config: { effort: "low" },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
          },
          { signal },
        );
        stream.on("text", onText);
        let answer;
        try {
          answer = await stream.finalMessage();
        } catch (error) {
          await count(stream.currentMessage?.usage);
          if (signal?.aborted) throw error;
          console.error("the AI service did not answer", error instanceof Anthropic.APIError ? error.status : (error as Error).name);
          throw new NoModel("The AI service did not answer");
        }
        await count(answer.usage);
        if (answer.stop_reason === "refusal") throw new NoModel("The AI service declined");
        if (answer.stop_reason !== "tool_use") return;
        // Sent back whole and unchanged: the thinking in it belongs to exactly this conversation.
        messages.push({ role: "assistant", content: answer.content });
        const results = answer.content.flatMap((b) => (b.type === "tool_use" ? [b] : [])).map(async (b): Promise<BetaToolResultBlockParam> => {
          const spec = allowed.get(b.name);
          const input = b.input as Record<string, unknown>;
          const fits = spec && typeof input === "object" && input !== null && (spec.input.required ?? []).every((k) => input[k] !== undefined);
          if (!fits) return { type: "tool_result", tool_use_id: b.id, is_error: true, content: JSON.stringify({ INVALID_JSON: JSON.stringify(b.input) }) };
          return { type: "tool_result", tool_use_id: b.id, content: await run(b.name, b.input) };
        });
        messages.push({ role: "user", content: await Promise.all(results) });
      }
    },
  };
}
