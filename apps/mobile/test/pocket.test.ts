import { beforeEach, describe, expect, it } from "vitest";
import { addTurn, applyClient, emptyCircle, NO_NOTICES, type Circle, type Home, type Person, type Portal } from "@ljuset/domain";
import { AppError, type Gateway, type Wrong } from "../src/gateway/gateway";
import { localName } from "../src/offline/queue";
import { nextViewing, Pocket, type Pockets } from "../src/pocket";

const AT = "2027-01-10T12:00:00.000Z";
const picture = (id: string) => ({ id, path: `p/${id}`, widths: [480, 960, 1600], width: 3, height: 2, blur: "", alt: "" });
const home = (id: string, short = false): Home =>
  ({ id, slug: id.toLowerCase(), address: `Provgatan ${id}`, status: "for-sale", hero: picture(`${id}-hero`), walk: short ? [] : [{ id: "kok", label: "Kök", pictures: [picture(`${id}-kok`)] }], surroundings: [], documents: [], viewings: [{ id: "V1", start: "2027-01-12T12:00:00.000Z", end: "2027-01-12T12:30:00.000Z", bookable: true }], highlights: [], description: [], areaTexts: [], mandatoryExtras: [] }) as unknown as Home;
const person = (id: string): Person => ({ id, name: `Prov ${id}`, language: "sv", state: "active", roles: ["member"], homes: [], notices: NO_NOTICES, createdAt: AT });

/** A portal with two clients, as strict about who is asking as the real one. */
function portal() {
  const circles: Record<string, Circle> = Object.fromEntries(["mia", "per"].map((id) => [id, { ...emptyCircle(), people: [person(id)] }]));
  const sessions = new Map([["word-mia", "mia"], ["word-per", "per"]]);
  let asking: string | undefined;
  const log: string[] = [];
  const s = { wrong: undefined as Wrong | undefined, circles, sessions, log };
  const who = () => {
    if (s.wrong) throw new AppError(s.wrong);
    const id = asking && sessions.get(asking);
    if (!id) throw new AppError("closed");
    return id;
  };
  const gateway: Gateway = {
    as: (word) => void (asking = word),
    portal: async (locale, mine) => {
      if (s.wrong) throw new AppError(s.wrong);
      if (mine) who();
      log.push(`portal ${locale} ${mine}`);
      return { homes: [home("A", !mine), home("B", !mine)] } as Portal;
    },
    me: async () => circles[who()]!,
    send: async (command) => {
      const id = who();
      log.push(command.do);
      return (circles[id] = applyClient(circles[id]!, id, command, () => true, AT));
    },
    upload: async (f) => (who(), log.push(`upload ${f.uri}`), `kept-${f.uri}`),
    look: async (code) => ({ code, door: "open" }),
    useKey: async (code) => {
      if (s.wrong) throw new AppError(s.wrong);
      if (code === "studio") return { status: "open", staff: true };
      if (code === "visning" && asking) {
        const id = who();
        circles[id] = { ...circles[id]!, visits: [{ id: "besok", personId: id, listingId: "A", createdAt: AT, checkedInAt: AT }] };
        return { status: "open", staff: false };
      }
      return sessions.has(`word-${code}`) ? { status: "open", staff: false, word: `word-${code}` } : { status: "spent" };
    },
    askForLink: async () => "sent",
    sendForm: async () => "delivered",
    saw: () => {},
    askState: async () => "off",
    ask: async () => Promise.reject(new AppError("network")),
    picture: (path, width) => `/${path}-${width}`,
    file: (uri) => ({ uri }),
    page: (p) => p,
    exportAll: async () => "{}",
    leave: async () => void sessions.delete((who(), asking!)),
    removeAll: async () => void (circles[who()] = emptyCircle()),
    keepPhone: async () => void who(),
    dropPhone: async () => void who(),
  };
  return { gateway, s };
}
/** What is left in a phone when the app is closed. */
function phone() {
  const disk = new Map<string, string>();
  const safe = { word: undefined as string | undefined };
  const homes: string[] = [];
  const dropped: string[] = [];
  let wiped = 0;
  const pockets: Pockets = {
    store: { read: async (n) => (disk.has(n) ? JSON.parse(disk.get(n)!) : undefined), write: async (n, v) => void disk.set(n, JSON.stringify(v)), drop: async (n) => void disk.delete(n) },
    safe: { readWord: async () => safe.word, keepWord: async (w) => void (safe.word = w), dropWord: async () => void (safe.word = undefined) },
    files: { dropMine: (n) => void dropped.push(n), dropEverything: () => void wiped++, keepHomes: async (wanted) => void homes.splice(0, homes.length, ...wanted.map((w) => w.url)) },
    now: () => AT,
  };
  return { pockets, disk, safe, homes, dropped, wiped: () => wiped };
}
const settled = () => new Promise((done) => setTimeout(done, 5));
let door: ReturnType<typeof portal>;
let mine: ReturnType<typeof phone>;
let app: Pocket;
const again = async () => {
  app = new Pocket(door.gateway, mine.pockets);
  await app.open("sv");
};
beforeEach(async () => {
  door = portal();
  mine = phone();
  await again();
});

describe("someone without a key", () => {
  it("sees the short homes, and takes their saved ones along when they come in", async () => {
    expect(app.state()).toMatchObject({ ready: true, signedIn: false, fresh: true, online: true });
    expect(app.state().portal!.homes[0]!.walk).toEqual([]);
    app.toggleSaved("B");
    app.do({ do: "tip", code: "x" });
    expect(app.state()).toMatchObject({ saved: ["B"], waiting: 0 });
    await app.useKey("mia");
    await settled();
    expect(app.state()).toMatchObject({ signedIn: true, saved: ["B"], waiting: 0 });
    expect(app.state().portal!.homes[0]!.walk).toHaveLength(1);
    expect(door.s.circles.mia!.plans[0]!.saved).toEqual(["B"]);
    expect(mine.disk.has("saved")).toBe(false);
  });
  it("is not let in by a key that is used up, or as someone from the Studio", async () => {
    expect(await app.useKey("gammal")).toEqual({ status: "spent" });
    expect(await app.useKey("studio")).toEqual({ status: "open", staff: true });
    expect(app.state().signedIn).toBe(false);
    expect(mine.safe.word).toBeUndefined();
  });
});

describe("without signal", () => {
  beforeEach(async () => void (await app.useKey("mia")));
  it("the app opens with everything it had, and what was written is there after it was closed", async () => {
    door.s.wrong = "network";
    app.do({ do: "ask", id: "Q", kind: "question", text: "Hej" });
    app.toggleSaved("A");
    await settled();
    await again();
    expect(app.state()).toMatchObject({ signedIn: true, online: false, fresh: false, waiting: 2, saved: ["A"] });
    expect(app.state().portal!.homes).toHaveLength(2);
    expect(app.state().circle.questions[0]!.text).toBe("Hej");
    door.s.wrong = undefined;
    await app.refresh();
    expect(app.state()).toMatchObject({ waiting: 0, online: true });
    expect(door.s.circles.mia).toMatchObject({ questions: [{ id: "Q" }], plans: [{ saved: ["A"] }] });
  });
  it("a code from a viewing is kept, and the pass is there when it has been used", async () => {
    door.s.wrong = "network";
    app.do({ do: "check-in-later", code: "visning" });
    await settled();
    expect(app.state().circle.visits).toEqual([]);
    door.s.wrong = undefined;
    await app.refresh();
    expect(app.state().circle.visits).toMatchObject([{ listingId: "A", checkedInAt: AT }]);
  });
  it("a form that was open while its picture was sent still knows which picture it is", async () => {
    app.do({ do: "book", book: { id: "BOK", address: "Provgatan 1" } });
    const name = localName();
    const receipt = (what: string) => ({ do: "receipt" as const, receipt: { id: "K", bookId: "BOK", what, amount: 100, on: "2027-01-02", kind: "none" as const, file: { file: name, type: "image/webp" as const } } });
    app.do(receipt("Kran"), [{ name, uri: "k.jpg", use: "receipt", type: "image/jpeg" }]);
    await settled();
    expect(app.ownFile(name)).toBe("k.jpg");
    app.do(receipt("Ny kran"));
    await settled();
    expect(app.state()).toMatchObject({ waiting: 0, refused: [] });
    expect(door.s.circles.mia!.receipts).toEqual([expect.objectContaining({ what: "Ny kran", file: { file: "kept-k.jpg", type: "image/webp" } })]);
  });
  it("no question may go out before the portal knows what was said about AI", async () => {
    expect(await app.agreed()).toBe(true);
    door.s.wrong = "network";
    app.do({ do: "ai", yes: false });
    await settled();
    expect(await app.agreed()).toBe(false);
    door.s.wrong = undefined;
    expect(await app.agreed()).toBe(true);
    expect(door.s.log).toContain("ai");
  });
  it("a picture is shown from the phone, also after the portal has it", async () => {
    await app.useKey("visning");
    const name = localName();
    app.do({ do: "diary-change", visitId: "besok", add: [{ file: name, width: 4, height: 3 }] }, [{ name, uri: "a.jpg", use: "picture", type: "image/jpeg" }]);
    expect(app.ownFile(name)).toMatchObject({ uri: "a.jpg" });
    await settled();
    expect(app.state().circle.diaries[0]!.pictures[0]!.file).toBe("kept-a.jpg");
    expect(app.ownFile("kept-a.jpg")).toBe("a.jpg");
    app.do({ do: "diary-change", visitId: "besok", remove: ["kept-a.jpg"] });
    await settled();
    expect(mine.dropped).toEqual(["a.jpg"]);
    expect(app.ownFile("kept-a.jpg")).toBeUndefined();
  });
});

describe("the homes to look at in a stairwell", () => {
  it("are the saved ones and those of a viewing, and nothing else", async () => {
    await app.useKey("mia");
    await settled();
    expect(mine.homes).toEqual([]);
    app.toggleSaved("B");
    await settled();
    expect(mine.homes).toEqual(["/p/B-hero-960", "/p/B-kok-960"]);
    await app.useKey("visning");
    await settled();
    expect(mine.homes).toContain("/p/A-kok-960");
  });
});

describe("going out", () => {
  beforeEach(async () => void (await app.useKey("mia")));
  it("leaves nothing in the phone, with or without signal", async () => {
    app.do({ do: "ask", id: "Q", kind: "question", text: "Hemligt" });
    await settled();
    door.s.wrong = "network";
    await app.leave();
    expect(app.state()).toMatchObject({ signedIn: false, waiting: 0 });
    expect(app.state().portal).toBeUndefined();
    expect([...mine.disk.values()].join()).not.toMatch(/Hemligt|Prov mia|Provgatan/);
    expect(mine.safe.word).toBeUndefined();
    expect(mine.wiped()).toBe(1);
  });
  it("happens by itself when Adam has shut the door, but what was not sent waits for the same person", async () => {
    door.s.wrong = "network";
    app.do({ do: "ask", id: "Q", kind: "question", text: "Hej" });
    await settled();
    door.s.wrong = undefined;
    door.s.sessions.clear();
    await app.refresh();
    expect(app.state()).toMatchObject({ signedIn: false, fresh: true });
    expect(app.state().portal!.homes[0]!.walk).toEqual([]);
    door.s.sessions.set("word-mia", "mia");
    await app.useKey("mia");
    await settled();
    expect(door.s.circles.mia!.questions).toHaveLength(1);
  });
  it("and someone else coming in never gets the first one's things", async () => {
    door.s.wrong = "network";
    app.do({ do: "ask", id: "Q", kind: "question", text: "Hej" });
    await settled();
    door.s.wrong = undefined;
    door.s.sessions.delete("word-mia");
    await app.refresh();
    await app.useKey("per");
    await settled();
    expect(app.state().circle.people[0]!.id).toBe("per");
    expect(door.s.circles.per!.questions).toEqual([]);
    expect(door.s.circles.mia!.questions).toEqual([]);
    await again();
    expect(app.state()).toMatchObject({ signedIn: true, waiting: 0 });
  });
  it("removes the account at the portal first, and not when that failed", async () => {
    door.s.wrong = "network";
    await expect(app.removeAll()).rejects.toThrow();
    expect(app.state().signedIn).toBe(true);
    door.s.wrong = undefined;
    await app.removeAll();
    expect(app.state().signedIn).toBe(false);
    expect(door.s.circles.mia!.people).toEqual([]);
  });
});

describe("the answer from the portal", () => {
  it("can be a no, which is told until it has been seen", async () => {
    await app.useKey("mia");
    app.do({ do: "check-in-later", code: "gammal" });
    await settled();
    expect(app.state().refused).toHaveLength(1);
    app.seen(app.state().refused[0]!);
    expect(app.state().refused).toEqual([]);
  });
  it("from the concierge is put in without asking for everything again", async () => {
    await app.useKey("mia");
    await app.answered((c) => addTurn(c, "mia", "T", { id: "1", question: "Hur?", at: AT, answer: { text: "Så.", sources: [], parts: [], by: "sources" } }));
    expect(app.state().circle.talks[0]!.turns).toHaveLength(1);
  });
});

describe("the next viewing", () => {
  it("is the one signed up for, at the time Adam has set last", () => {
    const circle = { ...emptyCircle(), people: [person("mia")], visits: [{ id: "x", personId: "mia", listingId: "A", viewingId: "V1", start: "2027-01-11T12:00:00.000Z", createdAt: AT }] };
    const homes = { homes: [home("A")] } as Portal;
    expect(nextViewing(circle, homes, new Date(AT))).toMatchObject({ start: "2027-01-12T12:00:00.000Z", visitId: "x" });
    expect(nextViewing({ ...circle, visits: [{ ...circle.visits[0]!, cancelledAt: AT }] }, homes, new Date(AT))).toBeUndefined();
    expect(nextViewing(circle, homes, new Date("2027-01-13T00:00:00Z"))).toBeUndefined();
  });
});

describe("a signal that comes back", () => {
  it("sends what waits, even if an earlier try is still on its way to failing", async () => {
    await app.useKey("mia");
    await settled();
    const send = door.gateway.send;
    let fail = () => {};
    door.gateway.send = () => new Promise((_, no) => (fail = () => no(new AppError("network"))));
    app.do({ do: "ask", id: "q", kind: "question", text: "Finns det cykelrum?" });
    await settled();
    door.gateway.send = send;
    const back = app.refresh();
    fail();
    await back;
    expect(app.state()).toMatchObject({ waiting: 0, online: true });
    expect(door.s.circles.mia!.questions.map((q) => q.text)).toEqual(["Finns det cykelrum?"]);
  });
});
