import { describe, expect, it } from "vitest";
import { captionsFile, CLOSING, cuesOf, emptyLibrary, englishOf, labelsOfFilm, paceFor, readFilmAsked, saysTooLittle, startAt, timelineOf, translatePortal, type FilmFile, type Library, type Portal } from "../src/index";

const film: FilmFile = { id: "F-1", listingId: "H", format: "tall", path: "f-1.mp4", type: "video/mp4", size: 1, seconds: 20, cues: [], pictures: ["V-1", "b"], clips: [], said: ["Ny väggfärg"], at: "", by: "adam" };
const picture = { path: "x", widths: [1], width: 1, height: 1, blur: "" };
const library = {
  ...emptyLibrary(),
  media: { a: picture, b: picture, "V-1": picture },
  versions: { "V-1": { id: "V-1", of: "a", label: { sv: "Ny väggfärg", en: "New wall colour", ai: false } } },
  films: { "F-1": film },
} as unknown as Library;

describe("the time in a film", () => {
  it("lays the scenes after each other and ends with a last page", () => {
    expect(timelineOf([4, 5, 2.5])).toEqual({ scenes: [{ from: 0, to: 4 }, { from: 4, to: 9 }, { from: 9, to: 11.5 }], closing: 11.5, total: 11.5 + CLOSING });
  });
  it("holds the last picture while someone is still speaking", () => {
    const line = timelineOf([4, 4], 20);
    expect(line.scenes[1]!.to).toBe(line.closing);
    expect(line.total).toBeGreaterThanOrEqual(20);
  });
  it("finds the pace that suits the voice, within what an eye can stand", () => {
    expect(paceFor(40, 8, 0)).toBe(5);
    expect(paceFor(40, 6, 10)).toBe(5);
    expect(paceFor(200, 4, 0)).toBe(8);
    expect(paceFor(5, 10, 0)).toBe(3);
  });
});

describe("what is said", () => {
  const script = "Välkommen till Provgatan 7. Här är tre rum med balkong mot väster, öppen spis i vardagsrummet och ett kök med plats för hela familjen.\nVi ses på visningen!";
  it("is cut into pieces that can be read, and nothing is lost", () => {
    const cues = cuesOf(script, 20);
    expect(cues.map((c) => c.text).join(" ")).toBe(script.replace("\n", " "));
    for (const c of cues) expect(c.text.length).toBeLessThanOrEqual(75);
    expect(cues[0]).toMatchObject({ from: 0, text: "Välkommen till Provgatan 7." });
    expect(cues.at(-1)!.to).toBe(20);
    for (const [i, c] of cues.entries()) expect(c.from).toBe(cues[i - 1]?.to ?? 0);
  });
  it("copes with a word longer than a line and with nothing at all", () => {
    expect(cuesOf("x".repeat(200), 10).map((c) => c.text).join("")).toHaveLength(200);
    expect(cuesOf("  \n ", 10)).toEqual([]);
  });
  it("can be moved, but not past the piece before or after", () => {
    const cues = [{ from: 0, to: 5, text: "a" }, { from: 5, to: 9, text: "b" }];
    expect(startAt(cues, 1, 3).map((c) => [c.from, c.to])).toEqual([[0, 3], [3, 9]]);
    expect(startAt(cues, 1, 30)[1]!.from).toBe(8.7);
    expect(startAt(cues, 1, -4)[1]!.from).toBe(0.3);
  });
  it("becomes a caption file in each language", () => {
    const cues = [{ from: 0, to: 61.25, text: "Kök & <hall>", en: "Kitchen" }, { from: 61.25, to: 63, text: "Slut" }];
    expect(captionsFile(cues, "sv")).toBe("WEBVTT\n\n00:00:00.000 --> 00:01:01.250\nKök &amp; &lt;hall&gt;\n\n00:01:01.250 --> 00:01:03.000\nSlut\n");
    expect(captionsFile(cues, "en")).not.toContain("Slut");
  });
  it("is not swapped for a translation of the same sentence elsewhere", () => {
    const portal = { homes: [{ headline: "Tre rum", films: { tall: { cues: [{ from: 0, to: 1, text: "Tre rum" }] } } }] } as unknown as Portal;
    expect(JSON.stringify(translatePortal(portal, { "Tre rum": "Three rooms" }))).toBe('{"homes":[{"headline":"Three rooms","films":{"tall":{"cues":[{"from":0,"to":1,"text":"Tre rum"}]}}}]}');
  });
});

describe("the labels of a film", () => {
  it("are those of its pictures and clips, each said once", () => {
    const altered = { sv: "Ny himmel", en: "New sky", ai: true };
    expect(labelsOfFilm(library, undefined, { pictures: ["V-1", "b", "V-1"], clips: [{ altered }, {}] })).toEqual([{ what: "Ny väggfärg", ai: false }, { what: "Ny himmel", ai: true }]);
    expect(englishOf({ ...library, films: { "F-1": { ...film, clips: [{ altered }] } } }, {})["Ny himmel"]).toBe("New sky");
  });
  it("follow when a picture is labelled after the film was made", () => {
    expect(saysTooLittle(library, undefined, film)).toBe(false);
    expect(saysTooLittle(library, { id: "H", altered: { b: { what: "Ny himmel" } } }, film)).toBe(true);
    // Its own label and what Adam has added stand together.
    expect(labelsOfFilm(library, { id: "H", altered: { a: { what: "tom vägg" } } }, film)).toEqual([{ what: "Ny väggfärg; tom vägg", ai: false }]);
  });
});

describe("what comes with a film", () => {
  const { id: _i, path: _p, type: _t, size: _z, said: _s, at: _a, by: _b, ...rest } = film;
  const asked = { ...rest, spoken: false };
  it("is read field by field", () => {
    expect(readFilmAsked(asked)).toEqual(asked);
    for (const bad of [null, { ...asked, format: "square" }, { ...asked, seconds: 0 }, { ...asked, seconds: 400 }, { ...asked, said: [] }, { ...asked, cues: [{ from: 3, to: 2, text: "x" }] }, { ...asked, cues: [{ from: 0, to: 40, text: "x" }] }]) expect(() => readFilmAsked(bad)).toThrow();
  });
  it("has its words written out when someone speaks", () => expect(() => readFilmAsked({ ...asked, spoken: true })).toThrow("film.cues"));
  it("tells what has been changed in a clip, and who allowed one from the air to be spread", () => {
    expect(() => readFilmAsked({ ...asked, clips: [{ air: { permit: " " } }] })).toThrow("film.clips");
    expect(() => readFilmAsked({ ...asked, clips: [{ altered: { sv: "", en: "", ai: true } }] })).toThrow("film.clips");
    expect(readFilmAsked({ ...asked, clips: [{ air: { permit: "LM2026/000001" } }] }).clips).toHaveLength(1);
  });
});
