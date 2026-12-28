import { applyClient, CHECKS, newId, type Check, type Circle, type ClientCommand, type Diary, type OwnPicture } from "@ljuset/domain";

/**
 * What the client has done that the portal does not know about yet. A viewing is often in a stairwell without signal,
 * so everything is written down here first, shown at once, and sent when it can be. Nothing in this file knows about
 * phones or networks, which is why all of it can be tested.
 */

/** Notes are sent as what has changed, since the same pass may be open on the web. */
export interface DiaryChange {
  do: "diary-change";
  visitId: string;
  /** The new notes, and what they were when the client began to write. */
  notes?: { from: string; to: string };
  checks?: Partial<Record<Check, boolean>>;
  add?: OwnPicture[];
  remove?: string[];
}
/** The code on the wall at a viewing, read without signal. */
export interface CheckInLater {
  do: "check-in-later";
  code: string;
}
export type Doing = ClientCommand | DiaryChange | CheckInLater;

/** A picture or a receipt that lies in the phone. Until it is sent, `name` stands for it wherever it belongs. */
export interface Attached {
  name: string;
  uri: string;
  use: "picture" | "receipt";
  type: string;
  /** What the portal called it. Kept, so that a second try does not send it again. */
  sent?: string;
}
export interface Item {
  id: string;
  at: string;
  doing: Doing;
  files: Attached[];
  /** How many times the portal has answered with trouble of its own. */
  tries?: number;
}
export type Queue = Item[];

const LOCAL = "local-";
export const localName = () => `${LOCAL}${newId()}`;
export const isLocal = (file: string) => file.startsWith(LOCAL);

/** `sending` is on its way and is left alone. */
export function add(queue: Queue, doing: Doing, at: string, brought: Attached[] = [], sending?: string): Queue {
  // A receipt can be changed again before the first of it has left the phone, and its picture then goes with both.
  const said = JSON.stringify(doing);
  const files = [...brought, ...queue.flatMap((i) => i.files).filter((f, n, all) => said.includes(f.name) && !brought.some((b) => b.name === f.name) && all.findIndex((x) => x.name === f.name) === n)];
  const last = queue.findIndex((i) => i.id !== sending && i.doing.do === "diary-change" && doing.do === "diary-change" && i.doing.visitId === doing.visitId);
  // The plan and the settings are always whole, so only the latest is worth sending.
  const older = doing.do === "plan" || doing.do === "settings" ? queue.filter((i) => i.id === sending || i.doing.do !== doing.do) : queue;
  if (last >= 0 && doing.do === "diary-change") {
    const old = queue[last]!;
    const joined = join(old.doing as DiaryChange, doing);
    const gone = new Set(joined.dropped);
    const whole = { ...old, doing: joined.change, files: [...old.files, ...brought].filter((f) => !gone.has(f.name)) };
    return queue.map((i, n) => (n === last ? whole : i));
  }
  return [...older, { id: newId(), at, doing, files }];
}

function join(a: DiaryChange, b: DiaryChange): { change: DiaryChange; dropped: string[] } {
  const added = [...(a.add ?? []), ...(b.add ?? [])];
  const removed = b.remove ?? [];
  // A picture that never left the phone is simply forgotten.
  const dropped = added.filter((p) => isLocal(p.file) && removed.includes(p.file)).map((p) => p.file);
  const add = added.filter((p) => !dropped.includes(p.file));
  const remove = [...(a.remove ?? []), ...removed.filter((f) => !dropped.includes(f))];
  const notes = b.notes ? { from: a.notes?.from ?? b.notes.from, to: b.notes.to } : a.notes;
  const checks = { ...a.checks, ...b.checks };
  return {
    dropped,
    change: { do: "diary-change", visitId: a.visitId, ...(notes ? { notes } : {}), ...(Object.keys(checks).length ? { checks } : {}), ...(add.length ? { add } : {}), ...(remove.length ? { remove } : {}) },
  };
}

/** The change laid on top of what the portal has right now. Two texts written in two places are both kept. */
export function wholeDiary(kept: Omit<Diary, "id" | "personId"> | undefined, change: DiaryChange): Extract<ClientCommand, { do: "diary" }> {
  const before = kept?.notes ?? "";
  const { from, to } = change.notes ?? { from: before, to: before };
  const notes = before === from || before === to || !before.trim() ? to : to.startsWith(before) ? to : [before, to].filter((t) => t.trim()).join("\n\n");
  const checks = CHECKS.filter((c) => change.checks?.[c] ?? kept?.checks.includes(c) ?? false);
  const gone = new Set(change.remove);
  const old = kept?.pictures ?? [];
  const pictures = [...old, ...(change.add ?? []).filter((p) => !old.some((x) => x.file === p.file))].filter((p) => !gone.has(p.file));
  return { do: "diary", visitId: change.visitId, ...(notes ? { notes } : {}), checks, pictures };
}

/** The command as the portal takes it, with the names it gave the files. Undefined for what is not a command. */
export function toSend(item: Item, circle: Circle): ClientCommand | undefined {
  const { doing } = item;
  if (doing.do === "check-in-later") return undefined;
  const command = doing.do === "diary-change" ? wholeDiary(circle.diaries.find((d) => d.id === doing.visitId), doing) : doing;
  return renamed(command, new Map(item.files.flatMap((f) => (f.sent ? [[f.name, f.sent] as const] : []))));
}
/** Puts the portal's own names in place of those the phone gave the files. */
export const renamed = <T>(doing: T, names: ReadonlyMap<string, string>): T => (names.size ? (JSON.parse([...names].reduce((text, [name, sent]) => text.replaceAll(name, sent), JSON.stringify(doing))) as T) : doing);

/** What the client sees: the portal's answer with their own latest on top. What no longer can be done is left out. */
export function shown(circle: Circle, queue: Queue, open: (listingId: string) => boolean): Circle {
  const me = circle.people[0]?.id;
  if (!me) return circle;
  return queue.reduce((now, item) => {
    const { doing } = item;
    if (doing.do === "check-in-later") return now;
    try {
      return applyClient(now, me, doing.do === "diary-change" ? wholeDiary(now.diaries.find((d) => d.id === doing.visitId), doing) : doing, open, item.at);
    } catch {
      return now;
    }
  }, circle);
}

/** `later` means that the portal could not be reached, and `trouble` that something is wrong there. `refused` means that it said no, and will say no again. */
export type Outcome = "later" | "trouble" | "refused" | "closed";
/** After this many the rest goes ahead, so that one thing never stands in the way of everything else. */
const PATIENCE = 6;
export interface Portal {
  send(command: ClientCommand): Promise<Circle>;
  /** Sends one file and gives back what the portal calls it. */
  upload(file: Attached): Promise<string>;
  /** Uses the code from a viewing. Gives back everything about the client, now with the visit. */
  checkIn(code: string): Promise<Circle>;
  /** What went wrong, in one word. */
  why(error: unknown): Outcome;
}
export interface Steps {
  /** The queue as it is now. More may have been added while something was on its way. */
  queue(): Queue;
  save(queue: Queue, sending?: string): void;
  circle(): Circle;
  took(circle: Circle): void;
  refused(item: Item): void;
}

/** Sends everything in the order it was done. Stops at the first thing that has to wait. */
export async function flush(portal: Portal, steps: Steps): Promise<"done" | "later" | "closed"> {
  for (;;) {
    const item = steps.queue()[0];
    if (!item) return "done";
    const change = (work: (i: Item) => Item | undefined) => steps.save(steps.queue().flatMap((i) => (i.id === item.id ? (work(i) ?? []) : [i])), item.id);
    steps.save(steps.queue(), item.id);
    try {
      for (const file of item.files.filter((f) => !f.sent)) {
        const sent = await portal.upload(file);
        steps.save(steps.queue().map((i) => ({ ...i, files: i.files.map((f) => (f.name === file.name ? { ...f, sent } : f)) })), item.id);
      }
      const ready = steps.queue().find((i) => i.id === item.id)!;
      const command = toSend(ready, steps.circle());
      steps.took(command ? await portal.send(command) : await portal.checkIn((ready.doing as CheckInLater).code));
      change(() => undefined);
    } catch (error) {
      const why = portal.why(error);
      const tries = (item.tries ?? 0) + 1;
      if (why === "later" || why === "closed" || (why === "trouble" && tries < PATIENCE)) {
        steps.save(why === "trouble" ? steps.queue().map((i) => (i.id === item.id ? { ...i, tries } : i)) : steps.queue());
        return why === "closed" ? "closed" : "later";
      }
      steps.refused(item);
      change(() => undefined);
    }
    steps.save(steps.queue());
  }
}
