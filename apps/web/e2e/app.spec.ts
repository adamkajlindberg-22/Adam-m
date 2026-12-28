import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { hashCode, newCode, type StaffCommand } from "@ljuset/domain";
import { build } from "esbuild";
import sharp from "sharp";
import type { Gateway } from "../../mobile/src/gateway/gateway";
import type { Pocket as PocketType, Pockets } from "../../mobile/src/pocket";
import { Stage } from "./stage";

/**
 * The app's own memory and its own way of asking, against the real portal. Only what the phone itself does is stood in
 * for: its network, its files and its safe. Made-up people and homes only.
 */
test.describe.configure({ mode: "serial" });
test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to run the whole chain.");
test.skip(({ viewport }) => viewport?.width !== 360, "Nothing here has a screen, so once is enough.");

const stage = new Stage();
const MOBILE = join(import.meta.dirname, "../../mobile/src");
const world = globalThis as unknown as { __signal: boolean; __disk: Map<string, Buffer> };
let folder = "";
let bundle = "";
test.beforeAll(async ({}, info) => {
  info.setTimeout(60_000);
  await stage.open(3860 + Number(process.env.PORT_OFFSET ?? 0) + info.parallelIndex);
  stage.agency.put("OBJ1", { StreetAddress: "ALVÄGEN 1", City: "TÄBY", slug: { current: "alvagen-1-al-obj1" } });
  expect((await stage.read()).status).toBe("ok");
  folder = mkdtempSync(join(tmpdir(), "ljuset-app-"));
  bundle = join(folder, "app.mjs");
  const stand: Record<string, string> = {
    "expo/fetch": "export const fetch = (...a) => (globalThis.__signal ? globalThis.fetch(...a) : Promise.reject(new TypeError('no signal')));",
    "react-native-passkeys": "export const isSupported = () => false; export const create = async () => null; export const get = async () => null;",
    "../phone/files":
      "export const upload = async (url, uri, type, headers) => { if (!globalThis.__signal) throw new TypeError('no signal'); const r = await globalThis.fetch(url, { method: 'POST', headers: { ...headers, 'content-type': type }, body: globalThis.__disk.get(uri) }); return { status: r.status, body: await r.text() }; };",
  };
  await build({
    stdin: { contents: `export { Pocket } from "./pocket"; export { localName } from "./offline/queue"; export { serverGateway } from "./gateway/server";`, resolveDir: MOBILE, loader: "ts" },
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: bundle,
    define: { "process.env.EXPO_PUBLIC_PORTAL_URL": JSON.stringify(stage.base) },
    plugins: [
      {
        name: "stand-ins",
        setup(b) {
          b.onResolve({ filter: /^(expo\/fetch|react-native-passkeys|\.\.\/phone\/files)$/ }, (a) => ({ path: a.path, namespace: "stand-in" }));
          b.onLoad({ filter: /.*/, namespace: "stand-in" }, (a) => ({ contents: stand[a.path]!, loader: "js" }));
        },
      },
    ],
  });
});
test.afterAll(async () => {
  await stage.close();
  if (folder) rmSync(folder, { recursive: true, force: true });
});
test.beforeEach(() => {
  world.__signal = true;
  world.__disk ??= new Map();
});

type App = { Pocket: new (g: Gateway, p: Pockets) => PocketType; localName: () => string; serverGateway: Gateway };
/** A phone of its own: the bundle is loaded anew, so that each has its own word to the portal. */
async function phone(name: string, kept = { disk: new Map<string, string>(), safe: { word: undefined as string | undefined } }) {
  const app = (await import(`${pathToFileURL(bundle).href}?${name}`)) as App;
  const pockets: Pockets = {
    store: { read: async (n) => (kept.disk.has(n) ? JSON.parse(kept.disk.get(n)!) : undefined), write: async (n, v) => void kept.disk.set(n, JSON.stringify(v)), drop: async (n) => void kept.disk.delete(n) },
    safe: { readWord: async () => kept.safe.word, keepWord: async (w) => void (kept.safe.word = w), dropWord: async () => void (kept.safe.word = undefined) },
    files: { dropMine: () => {}, dropEverything: () => {}, keepHomes: async () => {} },
    now: () => new Date().toISOString(),
  };
  const pocket = new app.Pocket(app.serverGateway, pockets);
  await pocket.open("sv");
  return { pocket, gateway: app.serverGateway, localName: app.localName, kept };
}
let adamPage: Page;
const adam = async (command: StaffCommand) => {
  const res = await adamPage.request.post(`${stage.base}/api/studio/circle`, { data: command });
  expect(res.status(), await res.text()).toBe(200);
};
async function invite(id: string) {
  const code = newCode();
  await adam({ do: "invite", id, role: "member", contact: { name: `Prov ${id}`, email: `${id}@example.se`, language: "sv" }, homes: ["OBJ1"], key: { id: `key-${id}`, hash: await hashCode(code) } });
  return code;
}
const until = (what: () => unknown) => expect.poll(what, { timeout: 10_000 });

let mia: Awaited<ReturnType<typeof phone>>;
test("a visitor sees the short homes, and a key opens the rest", async ({ browser }) => {
  adamPage = await browser.newPage();
  await stage.asAdam(adamPage.context());
  const code = await invite("mia");
  mia = await phone("mia");
  expect(mia.pocket.state()).toMatchObject({ signedIn: false, online: true });
  const [short] = mia.pocket.state().portal!.homes;
  expect(short).toMatchObject({ id: "OBJ1", locked: expect.anything() });
  expect((await fetch(mia.gateway.picture(short!.hero.path, short!.hero.widths[0]!))).headers.get("content-type")).toBe("image/webp");
  mia.pocket.toggleSaved("OBJ1");
  expect(await mia.gateway.look(code, "sv")).toMatchObject({ door: "open", name: "Prov mia" });
  expect(await mia.pocket.useKey(code)).toMatchObject({ status: "open" });
  await until(() => mia.pocket.state().portal?.homes[0]?.locked).toBeUndefined();
  await until(() => mia.pocket.state().waiting).toBe(0);
  expect(mia.pocket.state()).toMatchObject({ signedIn: true, saved: ["OBJ1"] });
  expect((await stage.circle(adamPage)).people.find((p) => p.id === "mia")?.name).toBe("Prov mia");
});

test("a viewing without signal: checked in, noted and photographed, and all of it arrives", async () => {
  const code = newCode();
  await adam({ do: "viewing-key", listingId: "OBJ1", until: new Date(Date.now() + 86_400_000).toISOString(), key: { id: "hall", code, hash: await hashCode(code) } });
  world.__signal = false;
  await mia.pocket.refresh();
  expect(mia.pocket.state().online).toBe(false);
  mia.pocket.do({ do: "check-in-later", code });
  expect(mia.pocket.state().waiting).toBe(1);
  world.__signal = true;
  await mia.pocket.refresh();
  const visit = () => mia.pocket.state().circle.visits.find((v) => v.listingId === "OBJ1")!;
  expect(visit()?.checkedInAt).toBeTruthy();

  world.__signal = false;
  const file = mia.localName();
  world.__disk.set("file:///bild", await sharp({ create: { width: 1200, height: 900, channels: 3, background: "#8899aa" } }).withExif({ IFD3: { GPSLatitude: "59/1 26/1 0/1" } }).jpeg().toBuffer());
  mia.pocket.do({ do: "diary-change", visitId: visit().id, notes: { from: "", to: "Tyst gata." }, checks: { sound: true } as never, add: [{ file, width: 1200, height: 900 }] }, [{ name: file, uri: "file:///bild", use: "picture", type: "image/jpeg" }]);
  mia.pocket.do({ do: "ask", id: "fraga", kind: "question", listingId: "OBJ1", text: "Finns det cykelrum?" });
  expect(mia.pocket.state().circle.diaries[0]).toMatchObject({ notes: "Tyst gata." });

  // The phone is put away and the app is closed before the signal is back.
  const again = await phone("mia-igen", mia.kept);
  expect(again.pocket.state()).toMatchObject({ signedIn: true, online: false, waiting: 2 });
  mia = again;
  world.__signal = true;
  await mia.pocket.refresh();
  expect(mia.pocket.state()).toMatchObject({ waiting: 0, refused: [], online: true });
  const own = mia.pocket.state().circle.diaries[0]!;
  expect(own.notes).toBe("Tyst gata.");
  expect(own.pictures).toHaveLength(1);

  const { uri, headers } = mia.gateway.file(own.pictures[0]!.file) as { uri: string; headers: Record<string, string> };
  const got = await fetch(uri, { headers });
  expect(got.status).toBe(200);
  expect((await sharp(Buffer.from(await got.arrayBuffer())).metadata()).exif, "nothing says where the picture was taken").toBeUndefined();
  expect((await fetch(uri)).status).toBe(404);
  const studio = await stage.circle(adamPage);
  expect(studio.visits.some((v) => v.personId === "mia" && v.checkedInAt)).toBe(true);
  expect(studio.diaries, "Adam never sees the notes").toEqual([]);
  expect(studio.questions.map((q) => q.text)).toEqual(["Finns det cykelrum?"]);
});

test("Adam's answer comes to the app, and nobody else's phone can read anything of it", async () => {
  await adam({ do: "answer", id: "fraga", text: "Ja, i källaren." });
  await mia.pocket.refresh();
  expect(mia.pocket.state().circle.questions[0]?.answer).toBe("Ja, i källaren.");

  const per = await phone("per");
  await per.pocket.useKey(await invite("per"));
  await until(() => per.pocket.state().signedIn).toBe(true);
  expect(per.pocket.state().circle).toMatchObject({ questions: [], diaries: [], visits: [] });
  expect(per.pocket.state().circle.people.map((p) => p.id)).toEqual(["per"]);
  const picture = mia.pocket.state().circle.diaries[0]!.pictures[0]!.file;
  const { uri, headers } = per.gateway.file(picture) as { uri: string; headers: Record<string, string> };
  expect((await fetch(uri, { headers })).status).toBe(404);
});

test("a phone can be told things until its owner signs out, and Adam's key opens nothing in the app", async () => {
  await mia.gateway.keepPhone!({ platform: "ios", token: "a".repeat(64) });
  await until(async () => (await stage.circle(adamPage)).people.find((p) => p.id === "mia")?.app).toBe(true);
  expect(JSON.parse(await mia.gateway.exportAll())).toBeTruthy();
  const word = mia.kept.safe.word!;
  await mia.pocket.leave();
  expect(mia.pocket.state()).toMatchObject({ signedIn: false });
  expect(mia.kept.safe.word).toBeUndefined();
  expect((await fetch(`${stage.base}/api/me`, { headers: { authorization: `Bearer ${word}` } })).status).toBe(401);
  expect((await stage.circle(adamPage)).people.find((p) => p.id === "mia")?.app).toBeFalsy();

  const cookie = (await adamPage.context().cookies(stage.base)).find((c) => c.name === "session")!.value;
  expect((await fetch(`${stage.base}/api/studio/circle`, { headers: { authorization: `Bearer ${cookie}` } })).status, "the Studio does not listen to the app's way of asking").toBe(401);
});

test("the account is gone everywhere when it is removed in the app", async () => {
  const eva = await phone("eva");
  await eva.pocket.useKey(await invite("eva"));
  await until(() => eva.pocket.state().signedIn).toBe(true);
  const word = eva.kept.safe.word!;
  await eva.pocket.removeAll();
  expect(eva.pocket.state()).toMatchObject({ signedIn: false });
  expect([...eva.kept.disk.values()].join(" ")).not.toContain("Prov eva");
  expect((await fetch(`${stage.base}/api/me`, { headers: { authorization: `Bearer ${word}` } })).status).toBe(401);
  expect((await stage.circle(adamPage)).people.some((p) => p.id === "eva")).toBe(false);
});
