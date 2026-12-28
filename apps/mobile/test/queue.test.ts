import { describe, expect, it } from "vitest";
import { applyClient, emptyCircle, NO_NOTICES, type Circle, type ClientCommand } from "@ljuset/domain";
import { add, flush, localName, shown, toSend, wholeDiary, type Attached, type DiaryChange, type Item, type Outcome, type Portal, type Queue } from "../src/offline/queue";

const AT = "2027-01-10T12:00:00.000Z";
const base: Circle = {
  ...emptyCircle(),
  people: [{ id: "mia", name: "Mia Prov", language: "sv", state: "active", roles: ["member"], homes: [], notices: NO_NOTICES, createdAt: AT }],
  visits: [{ id: "V", personId: "mia", listingId: "H", createdAt: AT, checkedInAt: AT }],
};
const open = () => true;
const change = (more: Partial<DiaryChange>): DiaryChange => ({ do: "diary-change", visitId: "V", ...more });
const photo = (name: string): Attached => ({ name, uri: `file:///${name}.jpg`, use: "picture", type: "image/jpeg" });
const size = { width: 4, height: 3 };

/** A portal that keeps a circle of its own, and answers as the test wants. */
function portal(circle = base) {
  const got: ClientCommand[] = [];
  const uploads: string[] = [];
  const state = { circle, down: false, refuse: (_: ClientCommand) => false, uploadsBeforeDown: Infinity };
  class Said extends Error {
    constructor(readonly outcome: Outcome) {
      super(outcome);
    }
  }
  const api: Portal = {
    send: async (command) => {
      if (state.down) throw new Said("later");
      if (state.refuse(command)) throw new Said("refused");
      got.push(command);
      return (state.circle = applyClient(state.circle, "mia", command, open, AT));
    },
    upload: async (file) => {
      if (state.down || uploads.length >= state.uploadsBeforeDown) throw new Said("later");
      uploads.push(file.name);
      return `kept-${uploads.length}`;
    },
    checkIn: async (code) => {
      if (state.down) throw new Said("later");
      if (code === "old") throw new Said("refused");
      return (state.circle = { ...state.circle, visits: [...state.circle.visits, { id: code, personId: "mia", listingId: "H2", createdAt: AT, checkedInAt: AT }] });
    },
    why: (e) => (e as Said).outcome,
  };
  return { api, got, uploads, state };
}
/** The phone: a queue, the latest answer, and what was refused. */
function phone(queue: Queue = [], circle = base) {
  const s = { queue, circle, refused: [] as Item[], saves: 0 };
  return {
    s,
    steps: {
      queue: () => s.queue,
      save: (q: Queue) => (s.saves++, void (s.queue = q)),
      circle: () => s.circle,
      took: (c: Circle) => void (s.circle = c),
      refused: (i: Item) => void s.refused.push(i),
    },
    see: () => shown(s.circle, s.queue, open),
  };
}

describe("what is done without signal", () => {
  it("is seen at once", () => {
    const q = add(add([], change({ notes: { from: "", to: "Ljust kök" }, checks: { light: true } }), AT), { do: "ask", id: "Q", kind: "question", text: "När?" }, AT);
    const circle = shown(base, q, open);
    expect(circle.diaries).toEqual([{ id: "V", personId: "mia", notes: "Ljust kök", checks: ["light"], pictures: [] }]);
    expect(circle.questions[0]).toMatchObject({ text: "När?", at: AT });
    expect(base.diaries).toEqual([]);
  });
  it("is sent in the order it was done, once each", async () => {
    const { api, got } = portal();
    const p = phone(add(add([], { do: "ask", id: "Q1", kind: "question", text: "Ett" }, AT), { do: "ask", id: "Q2", kind: "question", text: "Två" }, AT));
    expect(await flush(api, p.steps)).toBe("done");
    expect(got.map((c) => (c as { text: string }).text)).toEqual(["Ett", "Två"]);
    expect(p.s.queue).toEqual([]);
    expect(p.see().questions).toHaveLength(2);
    expect(await flush(api, p.steps)).toBe("done");
    expect(got).toHaveLength(2);
  });
  it("waits when the portal cannot be reached, and looks the same meanwhile", async () => {
    const { api, state, got } = portal();
    state.down = true;
    const p = phone(add([], change({ notes: { from: "", to: "Fukt i badrummet" } }), AT));
    const before = p.see();
    expect(await flush(api, p.steps)).toBe("later");
    expect(p.see()).toEqual(before);
    state.down = false;
    expect(await flush(api, p.steps)).toBe("done");
    expect(got).toHaveLength(1);
    expect(p.see()).toEqual(before);
  });
  it("tells about what was refused and goes on with the rest", async () => {
    const { api, state, got } = portal();
    state.refuse = (c) => c.do === "cancel";
    const p = phone(add(add([], { do: "cancel", visitId: "V" }, AT), { do: "ask", id: "Q", kind: "question", text: "Hej" }, AT));
    expect(await flush(api, p.steps)).toBe("done");
    expect(p.s.refused.map((i) => i.doing.do)).toEqual(["cancel"]);
    expect(got.map((c) => c.do)).toEqual(["ask"]);
  });
  it("never lets one thing that goes wrong stop the rest for good", async () => {
    const { api, got } = portal();
    const send = api.send;
    const trouble = { ...api, send: async (c: ClientCommand) => (c.do === "tip" ? Promise.reject(new Error("500")) : send(c)), why: () => "trouble" as const };
    const p = phone(add(add([], { do: "tip", code: "x" }, AT), { do: "ask", id: "Q", kind: "question", text: "Hej" }, AT));
    for (let i = 0; i < 5; i++) expect(await flush(trouble, p.steps)).toBe("later");
    expect(got).toEqual([]);
    expect(await flush(trouble, p.steps)).toBe("done");
    expect(p.s.refused).toHaveLength(1);
    expect(got).toHaveLength(1);
  });
  it("can be sent twice when the first answer was lost, and is still there once", async () => {
    const { api, state } = portal();
    const ask: ClientCommand = { do: "ask", id: "Q", kind: "question", text: "Hej" };
    await api.send(ask);
    const p = phone(add([], ask, AT));
    expect(await flush(api, p.steps)).toBe("done");
    expect(state.circle.questions).toHaveLength(1);
  });
  it("only sends the latest plan and settings", () => {
    const plan = (saved: string[]): ClientCommand => ({ do: "plan", plan: { saved, places: [] } });
    const q = add(add(add([], plan(["A"]), AT), { do: "tip", code: "x" }, AT), plan(["A", "B"]), AT);
    expect(q.map((i) => i.doing)).toEqual([{ do: "tip", code: "x" }, plan(["A", "B"])]);
  });
});

describe("the viewing pass", () => {
  it("gathers changes into one, and leaves the one on its way alone", () => {
    const first = add([], change({ notes: { from: "", to: "Lj" }, checks: { light: true } }), AT);
    const second = add(first, change({ notes: { from: "Lj", to: "Ljust" }, checks: { light: false, water: true } }), AT);
    expect(second).toHaveLength(1);
    expect(second[0]!.doing).toEqual(change({ notes: { from: "", to: "Ljust" }, checks: { light: false, water: true } }));
    expect(add(first, change({ checks: { water: true } }), AT, [], first[0]!.id)).toHaveLength(2);
  });
  it("keeps both texts when the same pass was written in on the web", () => {
    const kept = { notes: "Skrivet på datorn", checks: ["sound" as const], pictures: [] };
    expect(wholeDiary(kept, change({ notes: { from: "", to: "Skrivet i telefonen" }, checks: { water: true } }))).toEqual({ do: "diary", visitId: "V", notes: "Skrivet på datorn\n\nSkrivet i telefonen", checks: ["sound", "water"], pictures: [] });
    expect(wholeDiary(kept, change({ notes: { from: "Skrivet på datorn", to: "Skrivet på datorn, ändrat" } })).notes).toBe("Skrivet på datorn, ändrat");
    expect(wholeDiary(kept, change({ notes: { from: "Skrivet på datorn", to: "" } })).notes).toBeUndefined();
  });
  it("does not say the same thing twice when an answer was lost on the way", () => {
    const sent = change({ notes: { from: "", to: "Ljust" }, checks: { light: true }, add: [{ file: "kept-1", ...size }] });
    const once = wholeDiary(undefined, sent);
    expect(wholeDiary({ notes: once.notes, checks: once.checks, pictures: once.pictures }, sent)).toEqual(once);
  });
  it("shows a picture from the phone until the portal has its own", async () => {
    const { api, uploads, got } = portal();
    const [a, b] = [localName(), localName()];
    const p = phone(add(add([], change({ add: [{ file: a, ...size }] }), AT, [photo(a)]), change({ add: [{ file: b, ...size }] }), AT, [photo(b)]));
    expect(p.see().diaries[0]!.pictures.map((x) => x.file)).toEqual([a, b]);
    expect(await flush(api, p.steps)).toBe("done");
    expect(uploads).toEqual([a, b]);
    expect(got).toMatchObject([{ do: "diary", pictures: [{ file: "kept-1" }, { file: "kept-2" }] }]);
    expect(p.see().diaries[0]!.pictures.map((x) => x.file)).toEqual(["kept-1", "kept-2"]);
  });
  it("does not send a picture again after half has gone through", async () => {
    const { api, uploads, state } = portal();
    const [a, b] = [localName(), localName()];
    const p = phone(add([], change({ add: [{ file: a, ...size }, { file: b, ...size }] }), AT, [photo(a), photo(b)]));
    state.uploadsBeforeDown = 1;
    expect(await flush(api, p.steps)).toBe("later");
    state.uploadsBeforeDown = Infinity;
    expect(await flush(api, p.steps)).toBe("done");
    expect(uploads).toEqual([a, b]);
  });
  it("forgets a picture that was removed before it was sent, and removes one that was", () => {
    const a = localName();
    const q = add(add([], change({ add: [{ file: a, ...size }] }), AT, [photo(a)]), change({ remove: [a] }), AT);
    expect(q[0]).toMatchObject({ files: [], doing: { do: "diary-change", visitId: "V" } });
    expect(toSend(q[0]!, base)).toEqual({ do: "diary", visitId: "V", checks: [], pictures: [] });
    const kept = { checks: [], pictures: [{ file: "kept-1", ...size }] };
    expect(wholeDiary(kept, change({ remove: ["kept-1"] })).pictures).toEqual([]);
  });
});

describe("files in other places", () => {
  it("follow a receipt that is changed again before the first of it has left the phone", async () => {
    const name = localName();
    const book = { ...base, books: [{ id: "BOK", personId: "mia", address: "Provgatan 1", createdAt: AT }] };
    const receipt = (what: string) => ({ do: "receipt" as const, receipt: { id: "K", bookId: "BOK", what, amount: 100, on: "2027-01-02", kind: "repair" as const, file: { file: name, type: "image/webp" as const } } });
    const p = portal(book);
    const m = phone(add(add([], receipt("Kran"), AT, [{ ...photo(name), use: "receipt" }]), receipt("Ny kran"), AT), book);
    await flush(p.api, m.steps);
    expect(p.uploads).toEqual([name]);
    expect(m.s.refused).toEqual([]);
    expect(p.state.circle.receipts).toEqual([expect.objectContaining({ what: "Ny kran", file: { file: "kept-1", type: "image/webp" } })]);
  });
  it("take the portal's name in a receipt as well", async () => {
    const { api, got } = portal({ ...base, books: [{ id: "B", personId: "mia", address: "Provgatan 1", createdAt: AT }] });
    const name = localName();
    const receipt = { do: "receipt", receipt: { id: "R", bookId: "B", what: "Spis", amount: 9000, on: "2027-01-02", kind: "repair", file: { file: name, type: "image/webp", ...size } } } as ClientCommand;
    const p = phone(add([], receipt, AT, [{ ...photo(name), use: "receipt" }]), { ...base, books: [{ id: "B", personId: "mia", address: "Provgatan 1", createdAt: AT }] });
    expect(p.see().receipts[0]!.file!.file).toBe(name);
    await flush(api, p.steps);
    expect(got).toMatchObject([{ do: "receipt", receipt: { file: { file: "kept-1" } } }]);
  });
});

describe("the code at a viewing", () => {
  it("is used as soon as there is signal, and the notes after it", async () => {
    const { api, state } = portal();
    state.down = true;
    const p = phone(add([], { do: "check-in-later", code: "V2" }, AT));
    expect(await flush(api, p.steps)).toBe("later");
    expect(p.see().visits).toHaveLength(1);
    state.down = false;
    expect(await flush(api, p.steps)).toBe("done");
    expect(p.see().visits.map((v) => v.id)).toEqual(["V", "V2"]);
  });
  it("that has gone out is told to the client", async () => {
    const { api } = portal();
    const p = phone(add([], { do: "check-in-later", code: "old" }, AT));
    await flush(api, p.steps);
    expect(p.s.refused).toHaveLength(1);
  });
});
