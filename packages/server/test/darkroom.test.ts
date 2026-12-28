import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { askedViews, buildPortal, picturesToAsk, readCommand, records, readRecipe, RefusedError, versionInUse, type FilmAsked, type FilmFile, type Recipe, type StudioCommand } from "@ljuset/domain";
import { ENTRANCE } from "@ljuset/domain/overrides";
import { declaredIn } from "@ljuset/darkroom";
import { addPicture, askModel, exportPictures, keepFilm, makeVersion, ModelError, openCircle, openLibrary, openOwn, runClient, runCommand, runStaff, safePath, useFonts, type Files, type PictureModel } from "../src/index";
import { testDb, testFiles } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
let files: Files;
let room: string;
let other: string;
const HOME = "ADAM-prov";
const wall: Recipe = { paint: [{ id: "p1", area: [[10, 10], [60, 10], [60, 60], [10, 60]], colour: "#5b7a6a" }] };
const evening: Recipe = { dusk: { where: "outside", strength: 70, windows: [] } };
const text = (q: string) => db.as("portal_studio", (run) => run(q), "adam");
const upload = async (bytes: Uint8Array) => {
  const { versions } = await openLibrary(db);
  const made = await addPicture(bytes, files, false, (v) => versions[v]?.label);
  await say({ do: "picture", ...made });
  return made;
};
const say = (command: StudioCommand) => runCommand(db, command);

/** A grey room with a window, big enough for every size. */
async function photo(tone: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="1333"><rect width="2000" height="1333" fill="${tone}"/><rect x="1300" y="200" width="400" height="500" fill="#dfe9f2"/><rect y="1000" width="2000" height="333" fill="#8a6f55"/></svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 92 }).toBuffer());
}

beforeAll(async () => {
  useFonts(fileURLToPath(new URL("../../../apps/web/public/fonts", import.meta.url)));
  db = await testDb();
  files = await testFiles();
  await db.own("insert into portal.stores (source, synced_at) values ('adam', now())");
  room = (await upload(await photo("#b9b4aa"))).id;
  other = (await upload(await photo("#a4aab0"))).id;
  await say({ do: "own", id: HOME, facts: { address: "Provgatan 1" }, edit: { id: HOME, pictures: [room, other].map((id, order) => ({ id, sourceUrl: "", order, kind: "photo" as const })), sellerApprovedAt: "2026-12-01", visibility: "open" } });
}, 60_000);
afterAll(() => db.close());

const editOf = async () => (await openLibrary(db)).edits.find((e) => e.id === HOME)!;
const show = async (versions: Record<string, string>) => say({ do: "edit", edit: { ...(await editOf()), versions } });
const page = async () => buildPortal(await openLibrary(db), ENTRANCE).homes.find((h) => h.id === HOME)!;
const picturesOf = (h: Awaited<ReturnType<typeof page>>) => [h.hero, ...h.walk.flatMap((r) => r.pictures), ...h.surroundings];

describe("a version of a picture", () => {
  let painted: string;
  it("leaves the original as it was, to the last byte", async () => {
    const path = `originals/${room}.bin`;
    const before = Buffer.from((await files.read(path))!);
    painted = (await makeVersion({ db, files, of: room, recipe: wall })).id;
    expect(Buffer.from((await files.read(path))!).equals(before)).toBe(true);
    await expect(files.write(path, new Uint8Array([1]))).rejects.toThrow(/already kept/);
  });
  it("carries the label in every size, in the file and in the log", async () => {
    const library = await openLibrary(db);
    const version = library.versions[painted]!;
    expect(version).toMatchObject({ of: room, by: "adam", label: { ai: false } });
    expect(version.label!.sv).toMatch(/vägg/i);
    const kept = library.media[painted]!;
    expect(kept.mark![0]).toBeGreaterThan(5);
    const original = library.media[room]!;
    for (const w of kept.widths) {
      const bytes = (await files.read(`media/${kept.path}-${w}.webp`))!;
      expect(declaredIn(bytes)).toMatchObject({ version: painted });
      const { width, height } = await sharp(bytes).metadata();
      const corner = { left: Math.round(width * 0.94), top: Math.round(height * 0.955), width: Math.round(width * 0.04), height: Math.round(height * 0.025) };
      const mean = async (b: Uint8Array) => (await sharp(b).extract(corner).stats()).channels.slice(0, 3).reduce((n, c) => n + c.mean, 0) / 3;
      const plain = (await files.read(`media/${original.path}-${w}.webp`))!;
      expect(Math.abs((await mean(bytes)) - (await mean(plain))), `${w} px`).toBeGreaterThan(15);
    }
    const log = await text(`select by, action from portal.audit_log where "table" = 'media_versions' and row_id = '${painted}'`);
    expect(log).toEqual([{ by: "portal_studio:adam", action: "insert" }]);
  });
  it("shows its label and the original on the page, whatever Adam writes", async () => {
    await show({ [room]: painted });
    const shown = picturesOf(await page()).find((p) => p.id === room)!;
    expect(shown.path).toContain("versions/");
    expect(shown.altered!.what).toMatch(/vägg/i);
    expect(shown.altered!.original!.path).toBe((await openLibrary(db)).media[room]!.path);
    await say({ do: "edit", edit: { ...(await editOf()), altered: { [room]: { what: "Inget är ändrat" } } } });
    expect(picturesOf(await page()).find((p) => p.id === room)!.altered!.what).toMatch(/vägg.*; Inget är ändrat/i);
    const { altered: _a, ...plain } = await editOf();
    await say({ do: "edit", edit: plain });
  });
  it("needs no label for light, lines and words", async () => {
    const { id } = await makeVersion({ db, files, of: other, recipe: { light: { exposure: 20 }, shape: { tilt: 1 }, texts: [{ id: "t", kind: "measure", text: "4,20 m", at: [10, 80], to: [60, 80] }] } });
    const library = await openLibrary(db);
    expect(library.versions[id]!.label).toBeUndefined();
    expect(declaredIn((await files.read(`media/${library.media[id]!.path}-960.webp`))!)).toBeUndefined();
  });
  it("goes back to the original in one step", async () => {
    await show({});
    const shown = picturesOf(await page()).find((p) => p.id === room)!;
    expect(shown.altered).toBeUndefined();
    await show({ [room]: painted });
  });

  it("cannot be used for another picture, and nor can one that does not exist", async () => {
    await expect(show({ [other]: painted })).rejects.toThrow("edit.versions");
    await expect(show({ [room]: "V-finns-inte" })).rejects.toThrow("edit.versions");
    for (const versions of [{ [other]: painted }, { [room]: "V-finns-inte" }, { [room]: other }])
      await expect(text(`update portal.listing_overrides set edit = edit || '${JSON.stringify({ versions })}'`)).rejects.toThrow(/cannot be shown/);
  });
  it("is left out when the source has put in another picture since", async () => {
    const library = await openLibrary(db);
    const changed = { ...library, media: { ...library.media, [room]: { ...library.media[room]!, path: "en/annan/bild" } } };
    expect(versionInUse(library, { [room]: painted }, room)?.id).toBe(painted);
    expect(versionInUse(changed, { [room]: painted }, room)).toBeUndefined();
  });

  it("cannot be written into the database without the label", async () => {
    const add = (recipe: unknown, label: unknown, id = "V-smyg", of = room) =>
      db.as("portal_studio", async (q) => {
        await q("insert into portal.media (id, owner, picture) values ($1, 'adam', '{}')", [id]);
        await q("insert into portal.media_versions (id, media_id, base, recipe, label) values ($1, $2, 'x', $3::text::jsonb, $4::text::jsonb)", [id, of, JSON.stringify(recipe), label === undefined ? null : JSON.stringify(label)]);
      }, "adam");
    for (const recipe of [wall, evening, { made: { tool: "furnish", area: [0, 0, 50, 50], file: "M-x" } }]) {
      await expect(add(recipe, undefined)).rejects.toThrow(/labelled|No model/);
      await expect(add(recipe, { sv: "", en: "" })).rejects.toThrow(/labelled|No model/);
    }
    await expect(add({}, undefined, "V-smyg", painted)).rejects.toThrow(/always made from the original/);
  });
  it("can never be changed or taken away, not even by the owner of the database", async () => {
    for (const table of ["media_versions", "model_results", "films", "picture_requests"]) {
      await expect(db.own(`update portal.${table} set id = id`)).rejects.toThrow(/not changed/);
      await expect(db.own(`delete from portal.${table}`)).rejects.toThrow(/not changed/);
    }
    await expect(text("update portal.media_versions set label = null")).rejects.toThrow(/permission denied/);
    await expect(text(`insert into portal.media_versions (id, media_id, base, recipe, by) values ('V-x', '${room}', 'x', '{}', 'någon annan')`)).rejects.toThrow(/permission denied/);
  });
  it("is not taken from a browser, and nor is a picture, a result or a film", () => {
    for (const body of [{ do: "version" }, { do: "picture" }, { do: "result" }, { do: "film" }]) expect(() => readCommand(body), body.do).toThrow();
  });

  describe("from a model", () => {
    const made = { tool: "furnish" as const, area: [20, 30, 50, 50] as [number, number, number, number], style: "nordic" as const };
    it("is only a test when the stand-in made it, and never reaches a page", async () => {
      const { id: file } = await askModel({ db, files, of: other, made });
      const { id, library } = await makeVersion({ db, files, of: other, recipe: { made: { ...made, file } } });
      expect(library.versions[id]).toMatchObject({ test: true, label: { ai: true } });
      await expect(show({ [other]: id })).rejects.toThrow("edit.versions");
      await expect(text(`update portal.listing_overrides set edit = edit || '${JSON.stringify({ versions: { [other]: id } })}'`)).rejects.toThrow(/cannot be shown/);
      // Someone who says that it is real is not believed.
      await expect(
        db.as("portal_studio", async (q) => {
          await q("insert into portal.media (id, owner, picture) values ('V-akta', 'adam', '{}')");
          await q("insert into portal.media_versions (id, media_id, base, recipe, label) values ('V-akta', $1, 'x', $2::text::jsonb, $3::text::jsonb)", [other, JSON.stringify({ made: { ...made, file } }), JSON.stringify({ sv: "x", en: "x", ai: true })]);
        }, "adam"),
      ).rejects.toThrow(/stays a test/);
    });
    it("only changes the area that was asked for", async () => {
      const model: PictureModel = { name: "m", test: true, price: 0, make: async () => new Uint8Array(await sharp({ create: { width: 2000, height: 1333, channels: 3, background: "#c02020" } }).jpeg().toBuffer()) };
      await expect(askModel({ db, files, of: other, made, model })).rejects.toThrow(ModelError);
    });
    it("asks for no picture that costs money without a budget", async () => {
      let asked = false;
      const model: PictureModel = { name: "m", test: false, price: 1.5, make: async (p) => ((asked = true), p.picture) };
      await expect(askModel({ db, files, of: other, made, model })).rejects.toMatchObject({ why: "spent" });
      expect(asked).toBe(false);
    });
    it("stops the pictures at four fifths of the budget, before the chat", async () => {
      await db.own(`update portal.settings set rules = rules || '{"ai":{"monthly":100}}'`);
      await db.own("insert into portal.ai_usage (kind, cost) values ('chat', 78)");
      const model: PictureModel = { name: "m", test: false, price: 1.5, make: async (p) => p.picture };
      const { id, library } = await askModel({ db, files, of: other, made, model });
      expect(library.results[id]).toMatchObject({ test: false, model: "m" });
      await expect(askModel({ db, files, of: other, made, model })).rejects.toMatchObject({ why: "spent" });
    });
    it("says no to what hides the truth", async () => {
      const wish = (sv: string) => ({ tool: "possibility" as const, area: made.area, says: { sv, en: "x" } });
      for (const sv of ["Ta bort fuktskadan i taket", "Byt utsikten mot havet", "Gör rummet större", "Ta bort elstolpen"]) await expect(askModel({ db, files, of: other, made: wish(sv) }), sv).rejects.toThrow(RefusedError);
    });
  });

  it("reads a recipe from outside field by field", () => {
    expect(readRecipe(wall, "recipe")).toEqual(wall);
    for (const bad of [{ paint: [{ id: "a", area: [[0, 0]], colour: "#ffffff" }] }, { light: { exposure: 900 } }, { made: { tool: "erase", area: [0, 0, 10, 10], file: "x" } }, { label: { sv: "x" } }, { shape: { crop: [0, 0, 120, 10] } }]) expect(() => readRecipe(bad, "recipe"), JSON.stringify(bad)).toThrow();
    expect(() => readRecipe({ hide: [{ id: "a", kind: "photo", box: [10, 10, 60, 60] }] }, "recipe")).toThrow(RefusedError);
  });

  it("goes out with the label drawn in, in the file and in the list", async () => {
    const out = (await exportPictures({ files, library: await openLibrary(db), listingId: HOME }))!;
    expect(out.name).toMatch(/provgatan.*\.zip$/);
    const body = Buffer.from(out.bytes);
    const list = body.subarray(body.indexOf("Fil;Rum"));
    expect(list.toString("utf8")).toMatch(/Digitalt ändrad: .*vägg/i);
    const jpeg = body.subarray(body.indexOf(Buffer.from([0xff, 0xd8, 0xff])));
    expect(declaredIn(jpeg)).toMatchObject({ version: painted });
  });
  it("is known again when it comes back as an upload", async () => {
    const library = await openLibrary(db);
    const back = (await files.read(`media/${library.media[painted]!.path}-1600.webp`))!;
    const { id, picture } = await upload(back);
    expect(picture.declared).toEqual(library.versions[painted]!.label);
    // And what is made from it goes on saying so, even when only the light is changed.
    const made = await makeVersion({ db, files, of: id, recipe: { light: { exposure: 10 } } });
    expect(made.library.versions[made.id]!.label).toEqual(picture.declared);
  });
});

describe("a film", () => {
  const mp4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 1, 2, 3]);
  const film: FilmAsked = { listingId: HOME, format: "tall", seconds: 20, cues: [{ from: 0, to: 2, text: "Välkommen" }], spoken: true, pictures: [], clips: [] };
  it("carries the label of every picture in it", async () => {
    const used = (await editOf()).versions![room]!;
    const { id, library } = await keepFilm({ db, files, bytes: mp4, asked: { ...film, pictures: [used, other], clips: [{ altered: { sv: "Ny himmel", en: "New sky", ai: true } }] } });
    const said = library.versions[used]!.label!.sv;
    expect(library.films[id]).toMatchObject({ type: "video/mp4", said: [said, "Ny himmel"] });
    await say({ do: "edit", edit: { ...(await editOf()), films: { tall: id } } });
    expect((await page()).films!.tall).toMatchObject({ id, cues: film.cues, altered: [{ what: said, ai: false }, { what: "Ny himmel", ai: true }] });
    await expect(editOf().then((edit) => say({ do: "edit", edit: { ...edit, films: { wide: id } } }))).rejects.toThrow("edit.films");
  });
  it("cannot show another home's picture, a test, or one the seller has not said yes to", async () => {
    const made = (await makeVersion({ db, files, of: room, recipe: evening })).id;
    const before = await editOf();
    await say({ do: "edit", edit: { ...before, waiting: { [room]: made } } });
    await expect(keepFilm({ db, files, bytes: mp4, asked: { ...film, pictures: [made] } })).rejects.toThrow("pictures");
    await say({ do: "edit", edit: before });
    await expect(keepFilm({ db, files, bytes: mp4, asked: { ...film, pictures: ["ADAM-another"] } })).rejects.toThrow("pictures");
  });
  it("must be a film", () => expect(keepFilm({ db, files, bytes: new Uint8Array(20), asked: film })).rejects.toThrow("file"));
  it("is read a piece at a time", async () => {
    const [{ path }] = Object.values((await openLibrary(db)).films) as [FilmFile];
    const kept = (await files.open(`films/${path}`))!;
    expect(kept.size).toBe(mp4.length);
    expect(new Uint8Array(await new Response(kept.part(4, 7)).arrayBuffer())).toEqual(mp4.slice(4, 8));
    expect(await files.open("films/none.mp4")).toBeUndefined();
  });
});

describe("the folders", () => {
  it("lets no page reach an original or what a model gave", async () => {
    const route = await readFile(fileURLToPath(new URL("../../../apps/web/app/media/[...path]/route.ts", import.meta.url)), "utf8");
    expect(route).toContain("`media/$" + "{");
    expect(route).toContain("safePath(path)");
    expect(safePath("media/../originals/x.webp")).toBe(false);
  });
});

describe("the seller's approval", () => {
  const invite = (id: string, role: "seller" | "member", home?: string) => runStaff(db, "adam", { do: "invite", id, role, contact: { name: `Test ${id}`, email: `${id}@example.test`, language: "sv" }, homes: [], ...(home ? { home } : {}), key: { id: `key-${id}`, hash: id.padEnd(64, "0").replace(/[^0-9a-f]/g, "a") } });
  const as = (who: string, q: string) => db.as("portal_person", (run) => run(q), who);
  let waiting: string;
  it("shows the seller, and nobody else, a version that is not out yet", async () => {
    waiting = (await makeVersion({ db, files, of: room, recipe: evening })).id;
    await say({ do: "edit", edit: { ...(await editOf()), waiting: { [room]: waiting } } });
    await invite("sara", "seller", HOME);
    await invite("mia", "member");
    const library = await openLibrary(db);
    const pictures = picturesToAsk(library, records(library).find((r) => r.stored.listing.id === HOME)!);
    expect(pictures.find((p) => p.id === room)?.version).toBe(waiting);
    await runStaff(db, "adam", { do: "ask-pictures", id: "q1", listingId: HOME, pictures });
    const [seen] = (await openOwn(db, "sara")).pictureRequests;
    // The database's own way to the pictures gives what the test link's does.
    expect(seen!.views).toEqual(askedViews(library, seen!));
    expect(seen!.views!.find((v) => v.id === room)).toMatchObject({ version: waiting, label: { ai: false }, original: { path: library.media[room]!.path } });
    expect(JSON.stringify(await page())).not.toContain(library.media[waiting]!.path);
    expect((await openOwn(db, "mia")).pictureRequests).toEqual([]);
    expect(await as("mia", "select portal.asked_pictures('q1') as p")).toEqual([{ p: [] }]);
    await expect(as("sara", "select * from portal.media_versions")).rejects.toThrow("permission denied");
  });
  it("is refused about other homes' pictures, and cannot be written by or for someone else", async () => {
    await expect(runStaff(db, "adam", { do: "ask-pictures", id: "q2", listingId: HOME, pictures: [{ id: "someone-elses" }] })).rejects.toThrow("pictures");
    const row = (id: string, who: string) => `insert into portal.picture_answers (id, request_id, user_id, name, says, text, version) values ('${id}', 'q1', '${who}', 'x', 'yes', 'x', '1')`;
    await expect(as("mia", row("x1", "mia"))).rejects.toThrow("row-level security");
    await expect(as("sara", row("x2", "mia"))).rejects.toThrow("row-level security");
    await expect(text(row("x3", "sara"))).rejects.toThrow("permission denied");
  });
  it("is kept as it was given", async () => {
    const answer = { do: "pictures", requestId: "q1", name: "Sara Prov", text: "Jag har sett bilderna.", version: "1 sv" } as const;
    await runClient(db, "sara", { ...answer, id: "s1", says: "changes", notes: { [room]: "För mörkt" } });
    await runClient(db, "sara", { ...answer, id: "s2", says: "yes", notes: {} });
    expect((await openCircle(db, "adam")).pictureAnswers).toMatchObject([{ id: "s1", notes: { [room]: "För mörkt" } }, { id: "s2", says: "yes", name: "Sara Prov", personId: "sara" }]);
    for (const q of ["update portal.picture_answers set says = 'yes'", "delete from portal.picture_answers", "update portal.picture_requests set pictures = '[1]'"]) await expect(as("sara", q), q).rejects.toThrow("permission denied");
    await expect(db.own("update portal.picture_requests set by = 'x'")).rejects.toThrow("added to but not changed");
  });
});
