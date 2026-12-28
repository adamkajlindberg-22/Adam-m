import { afterEach, describe, expect, it, vi } from "vitest";
import { NoModel, SYSTEM, TOOLS } from "@ljuset/concierge";
import { claudeModel, costOf, type Tokens } from "../src/index";

type Request = Record<string, unknown> & { messages: { role: string; content: unknown }[] };
interface Reply {
  text?: string[];
  tools?: { id: string; name: string; input: unknown }[];
  stop?: string;
  fails?: Error;
}
const usage = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 1000, cache_creation_input_tokens: null };

/** Stands in for the service: one reply per request, and a copy of what was asked. */
function service(...replies: Reply[]) {
  const asked: Request[] = [];
  const stream = (request: Request) => {
    asked.push(structuredClone(request));
    const reply = replies.shift()!;
    let tell = (_: string) => {};
    return {
      on: (_: "text", f: typeof tell) => void (tell = f),
      currentMessage: reply.fails ? { usage } : undefined,
      async finalMessage() {
        reply.text?.forEach((t) => tell(t));
        if (reply.fails) throw reply.fails;
        const content = [{ type: "thinking", thinking: "", signature: "signed" }, ...(reply.text ?? []).map((text) => ({ type: "text", text })), ...(reply.tools ?? []).map((t) => ({ type: "tool_use", ...t }))];
        return { content, usage, stop_reason: reply.stop ?? (reply.tools ? "tool_use" : "end_turn") };
      },
    };
  };
  return { asked, client: { beta: { messages: { stream } } } as unknown as NonNullable<Parameters<typeof claudeModel>[0]["client"]> };
}
async function write(s: ReturnType<typeof service>, run = async (_name: string, _input: unknown) => "Avgiften är 5 000 kr.", signal?: AbortSignal) {
  const counted: [string, Tokens][] = [];
  let text = "";
  const model = claudeModel({ client: s.client, used: (name, tokens) => void counted.push([name, tokens]) })!;
  const done = model.write({ system: SYSTEM, talk: [{ role: "user", content: "Vad är avgiften?" }], tools: TOOLS, run, onText: (t) => void (text += t), signal });
  await done.catch(() => {});
  return { done, counted, text: () => text };
}

describe("the way to Claude", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("does not exist without a key of its own, whatever else is in the environment", () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "somebody-elses");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "somebody-elses");
    vi.stubEnv("CONCIERGE_API_KEY", "");
    expect(claudeModel({ used: () => {} })).toBeUndefined();
  });
  it("refuses a model whose price is not known, since its cost could not be counted", () => {
    vi.stubEnv("CONCIERGE_MODEL", "a-model-nobody-priced");
    expect(() => claudeModel({ used: () => {}, client: service().client })).toThrow(/price/i);
  });
  it("sends the instructions apart from the question and lets the words come as they are written", async () => {
    const s = service({ text: ["Avgiften är ", "5 000 kr [1]."] });
    const { done, text, counted } = await write(s);
    await done;
    expect(text()).toBe("Avgiften är 5 000 kr [1].");
    expect(s.asked[0]).toMatchObject({ system: [{ text: SYSTEM, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: "Vad är avgiften?" }], output_config: { effort: "low" } });
    expect(s.asked[0]).not.toHaveProperty("temperature");
    expect(s.asked[0]).not.toHaveProperty("thinking");
    expect(counted).toEqual([[expect.any(String), { input: 100, output: 20, cacheRead: 1000, cacheWrite: 0 }]]);
    expect(costOf(counted[0]![0], { input: 1e6, output: 0, cacheRead: 0, cacheWrite: 0 })).toBeGreaterThan(0);
  });
  it("gives back what the tools found, with the model's own turn unchanged", async () => {
    const s = service({ tools: [{ id: "a", name: "look_up_home", input: { home: "Hamngatan 1" } }] }, { text: ["Klart."] });
    const seen: unknown[] = [];
    const { done, counted } = await write(s, async (name, input) => (seen.push([name, input]), "Avgiften är 5 000 kr."));
    await done;
    expect(seen).toEqual([["look_up_home", { home: "Hamngatan 1" }]]);
    expect(s.asked[1]!.messages[1]).toEqual({ role: "assistant", content: [{ type: "thinking", thinking: "", signature: "signed" }, { type: "tool_use", id: "a", name: "look_up_home", input: { home: "Hamngatan 1" } }] });
    expect(s.asked[1]!.messages[2]).toEqual({ role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: "Avgiften är 5 000 kr." }] });
    expect(counted).toHaveLength(2);
  });
  it("does not run a tool that does not exist or lacks what it needs", async () => {
    const s = service({ tools: [{ id: "a", name: "delete_everything", input: {} }, { id: "b", name: "search_documents", input: {} }] }, { text: ["Klart."] });
    const run = vi.fn(async () => "");
    await (await write(s, run)).done;
    expect(run).not.toHaveBeenCalled();
    expect(s.asked[1]!.messages[2]!.content).toEqual([expect.objectContaining({ is_error: true }), expect.objectContaining({ is_error: true })]);
  });
  it("stops looking things up after a few rounds", async () => {
    const more = { tools: [{ id: "a", name: "look_up_home", input: {} }] };
    const s = service(more, more, more, more, { text: ["Klart."] });
    await (await write(s)).done;
    expect(s.asked.map((a) => a.tool_choice)).toEqual([undefined, undefined, undefined, undefined, { type: "none" }]);
  });
  it("hands over to the sources when the service fails or declines, and still counts what it cost", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await write(service({ fails: new Error("down") }));
    await expect(failed.done).rejects.toBeInstanceOf(NoModel);
    expect(failed.counted).toHaveLength(1);
    await expect((await write(service({ stop: "refusal" }))).done).rejects.toBeInstanceOf(NoModel);
  });
  it("lets go when the reader does", async () => {
    const stop = new AbortController();
    stop.abort();
    const { done } = await write(service({ fails: new Error("aborted") }), undefined, stop.signal);
    await expect(done).rejects.not.toBeInstanceOf(NoModel);
  });
});
