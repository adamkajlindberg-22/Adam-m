import { describe, expect, it } from "vitest";
import { isUntouched, labelOf, needsLabel, refusalOf, refusalOfWish, tidy, type Recipe } from "@ljuset/domain";
import { autoLight, autoShape, blank, colourOf, declaredIn, develop, drift, labelText, layMade, lensOf, lookOf, xmpInJpeg, xmpOf, type Pixels } from "../src";

const make = (width: number, height: number, at: (x: number, y: number) => [number, number, number]): Pixels => {
  const p = blank(width, height);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) p.data.set([...at(x, y), 255], i);
  return p;
};
const seen = (p: Pixels, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)];
/** A room with door frames, shelves and a window, all upright. */
const room = make(600, 400, (x, y) => {
  if (x > 380 && x < 500 && y > 60 && y < 220) return [235, 240, 250];
  if ([40, 41, 120, 121, 200, 201, 300, 301, 379, 380, 500, 501, 560, 561].includes(x)) return [60, 50, 45];
  return y > 300 ? [150, 115, 80] : [190, 184, 176];
});

describe("a recipe on the original", () => {
  it("never writes to the original and does nothing when it is empty", () => {
    const before = new Uint8ClampedArray(room.data);
    const all: Recipe = { light: { exposure: 60, shadows: 40, contrast: 30, warmth: -20, saturation: 20 }, shape: { tilt: 3, vertical: 10, crop: [5, 5, 80, 80] }, hide: [{ id: "a", kind: "face", box: [10, 10, 10, 10] }], paint: [{ id: "p", area: [[0, 0], [60, 0], [60, 70], [0, 70]], colour: "#335577" }], dusk: { where: "inside", strength: 80, windows: [] } };
    develop(room, all);
    expect(room.data).toEqual(before);
    expect(develop(room, {}).data).toEqual(before);
    expect(develop(room, { light: { exposure: 0 }, shape: { tilt: 0, crop: [0, 0, 100, 100] }, hide: [], paint: [], texts: [] }).data).toEqual(before);
    expect(isUntouched({ light: { exposure: 0 }, shape: { crop: [0, 0, 100, 100] } })).toBe(true);
  });
  it("lifts dark corners more than bright ones, and exposure lifts all", () => {
    const p = make(400, 200, (x) => (x < 200 ? [40, 40, 40] : [210, 210, 210]));
    const lifted = develop(p, { light: { shadows: 60 } });
    expect(seen(lifted, 40, 100)[0]!).toBeGreaterThan(50);
    expect(Math.abs(seen(lifted, 360, 100)[0]! - 210)).toBeLessThan(6);
    const more = develop(p, { light: { exposure: 40 } });
    expect(seen(more, 40, 100)[0]!).toBeGreaterThan(48);
    expect(seen(more, 360, 100)[0]!).toBeGreaterThan(215);
  });
  it("turns warm into neutral without changing how bright it is", () => {
    const p = make(60, 40, () => [180, 160, 130]);
    const [r, , b] = seen(develop(p, { light: { warmth: -50 } }), 30, 20) as [number, number, number];
    expect(r - b).toBeLessThan(36);
  });
});

describe("shape", () => {
  it("finds its way there and back for every slider at once", () => {
    const lens = lensOf({ turn: 90, tilt: 3.4, vertical: 18, horizontal: -9, lens: 25, crop: [4, 6, 80, 86] }, 3000, 2000);
    for (const at of [[0, 0], [100, 0], [50, 50], [12, 88], [100, 100]] as [number, number][]) {
      const back = lens.toFinished(lens.toOriginal(at));
      expect(back[0]).toBeCloseTo(at[0], 2);
      expect(back[1]).toBeCloseTo(at[1], 2);
    }
  });
  it("never shows anything from outside the original", () => {
    for (const shape of [{ tilt: 10 }, { tilt: -7, vertical: 30, lens: -30 }, { horizontal: 30, lens: 30 }]) {
      const lens = lensOf(shape, 1500, 1000);
      for (let i = 0; i <= 20; i++)
        for (const at of [[i * 5, 0], [i * 5, 100], [0, i * 5], [100, i * 5]] as [number, number][])
          for (const v of lens.toOriginal(at)) expect(v > -0.01 && v < 100.01).toBe(true);
    }
  });
  it("keeps the proportions, so a room cannot be pulled wider", () => {
    const lens = lensOf({ tilt: 4, vertical: 12 }, 1500, 1000);
    expect(lens.width / lens.height).toBeCloseTo(1.5, 2);
    expect(lensOf({ turn: 90 }, 1500, 1000)).toMatchObject({ width: 1000, height: 1500 });
  });
  it("turns a quarter clockwise", () => {
    const p = make(4, 2, (x, y) => (x === 0 && y === 0 ? [255, 0, 0] : [0, 0, 0]));
    const turned = develop(p, { shape: { turn: 90 } });
    expect([turned.width, turned.height]).toEqual([2, 4]);
    expect(seen(turned, 1, 0)[0]).toBe(255);
  });
  it("finds how far the camera leaned, both ways, and leaves a straight picture alone", () => {
    expect(autoShape(room)).toEqual({});
    for (const tilt of [-3, 2.4]) {
      const leaned = develop(room, { shape: { tilt } });
      expect(autoShape(leaned).tilt).toBeGreaterThan(-tilt - 0.7);
      expect(autoShape(leaned).tilt).toBeLessThan(-tilt + 0.7);
    }
    const back = develop(room, { shape: { vertical: 16 } });
    expect(autoShape(back).vertical).toBeLessThan(-8);
    expect(autoShape(make(300, 200, () => [128, 128, 128]))).toEqual({});
  });
});

describe("what belongs to a person", () => {
  it("cannot be brought back from under the cover", () => {
    // Fine stripes, such as letters on a plate, become one even tone.
    const p = make(600, 400, (x) => (x % 6 < 3 ? [0, 0, 0] : [255, 255, 255]));
    const covered = develop(p, { hide: [{ id: "a", kind: "plate", box: [40, 40, 20, 8] }] });
    const row = Array.from({ length: 100 }, (_, i) => seen(covered, 250 + i, 175)[0]!);
    expect(Math.max(...row) - Math.min(...row)).toBeLessThan(30);
    expect(seen(covered, 20, 20)).toEqual(seen(p, 20, 20));
  });
  it("is covered to the very edge of the box", () => {
    const p = make(200, 100, (x, y) => (x >= 80 && x < 120 && y >= 40 && y < 60 ? ((x + y) % 2 ? [255, 0, 0] : [0, 255, 255]) : [128, 128, 128]));
    const covered = develop(p, { hide: [{ id: "a", kind: "face", box: [38, 36, 24, 28] }] });
    for (const [x, y] of [[80, 40], [119, 59], [100, 50]] as const) for (const v of seen(covered, x, y)) expect(Math.abs(v - 128)).toBeLessThan(12);
  });
});

describe("another colour on a wall", () => {
  const wall = make(400, 300, (x, y) => {
    if (x > 300 && y > 200) return [240, 238, 235];
    // Shadow to the left, and a crack.
    const s = 0.7 + (0.3 * x) / 400;
    if (x === 150) return [70, 66, 62];
    return [200 * s, 190 * s, 178 * s];
  });
  const painted = develop(wall, { paint: [{ id: "a", area: [[0, 0], [100, 0], [100, 100], [0, 100]], colour: "#5d7466" }] });
  it("is the colour that was chosen", () => {
    const [r, g, b] = seen(painted, 230, 50) as [number, number, number];
    const t = colourOf("#5d7466");
    [r, g, b].forEach((v, k) => expect(Math.abs(v - t[k]!)).toBeLessThan(10));
  });
  it("keeps the shadow and the crack, so no fault is painted over", () => {
    expect(seen(painted, 5, 50)[1]!).toBeLessThan(seen(painted, 380, 50)[1]! - 15);
    expect(seen(painted, 150, 50)[1]!).toBeLessThan(seen(painted, 153, 50)[1]! * 0.6);
  });
});

describe("what a model has made", () => {
  const area: [number, number, number, number] = [0, 50, 100, 50];
  it("is only used inside the marked area", () => {
    const made = make(300, 200, () => [255, 0, 255]);
    const p = develop(room, { made: { tool: "furnish", area, file: "M-1" } }, made);
    for (let x = 0; x < 600; x += 37) expect(seen(p, x, 150)).toEqual(seen(room, x, 150));
    expect(seen(p, 300, 350)).toEqual([255, 0, 255]);
    expect(() => develop(room, { made: { tool: "furnish", area, file: "M-1" } })).toThrow();
    layMade(blank(10, 10), made, area);
  });
  it("is told from another room", () => {
    expect(drift(room, room, area)).toBe(0);
    expect(drift(room, make(600, 400, (x, y) => (y < 200 ? [seen(room, x, y)[0]!, seen(room, x, y)[1]!, seen(room, x, y)[2]!] : [20, 20, 20])), area)).toBeLessThan(0.05);
    expect(drift(room, make(600, 400, (x) => (x % 200 < 100 ? [20, 60, 120] : [90, 30, 20])), area)).toBeGreaterThan(0.2);
  });
});

describe("light without a hand on it", () => {
  it("leaves a good picture alone and helps a dark and yellow one", () => {
    expect(autoLight(make(300, 200, (x) => [150 + x / 6, 148 + x / 6, 144 + x / 6]))).not.toHaveProperty("exposure");
    const dark = make(300, 200, (x) => [70 + x / 10, 60 + x / 10, 44 + x / 12]);
    const light = autoLight(dark);
    expect(light.exposure).toBeGreaterThan(10);
    expect(light.warmth).toBeLessThan(-10);
    const [before, after] = [lookOf(dark), lookOf(develop(dark, { light }))];
    expect(after.middle).toBeGreaterThan(before.middle);
    expect(after.warmth).toBeLessThan(before.warmth);
  });
});

describe("the label", () => {
  const wall = { id: "a", area: [[0, 0], [10, 0], [10, 10]] as [number, number][], colour: "#ffffff" };
  it("follows from what was done and from nothing else", () => {
    expect(needsLabel({ light: { exposure: 90 }, shape: { tilt: 4 }, hide: [{ id: "a", kind: "face", box: [0, 0, 5, 5] }], texts: [{ id: "t", kind: "room", text: "Kök", at: [1, 1] }] })).toBe(false);
    for (const recipe of [{ paint: [wall] }, { dusk: { where: "outside", strength: 1, windows: [] } }, { made: { tool: "furnish", area: [0, 0, 100, 60], file: "M-1" } }] satisfies Recipe[]) {
      expect(needsLabel(recipe)).toBe(true);
      expect(labelOf(recipe)?.sv.length).toBeGreaterThan(10);
      expect(labelOf(recipe)?.en.length).toBeGreaterThan(10);
    }
    expect(needsLabel({ dusk: { where: "outside", strength: 0, windows: [] } })).toBe(false);
  });
  it("names everything that is not so, and says when it is AI", () => {
    const label = labelOf({ paint: [wall], made: { tool: "possibility", area: [0, 0, 50, 50], file: "M-1", says: { sv: "Nytt kök med ekluckor.", en: "New kitchen with oak doors." } } })!;
    expect(labelText(label, "sv")).toBe("Ändrad med AI: visar en möjlighet, nytt kök med ekluckor; väggarna har en annan färg i verkligheten");
    expect(labelText(label, "en")).toBe("Altered with AI: shows a possibility, new kitchen with oak doors; the walls have another colour in reality");
  });
  it("stands in the file and is read again when the file comes back", () => {
    const label = labelOf({ dusk: { where: "outside", strength: 50, windows: [] } })!;
    const xmp = xmpOf({ label, title: 'Huset <"&\'>', version: "V-12345678-1234" });
    const jpeg = xmpInJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), xmp);
    expect(declaredIn(jpeg)).toEqual({ ai: false, version: "V-12345678-1234" });
    expect(new TextDecoder().decode(jpeg)).toContain("Digitalt ändrad: dagsbild som gjorts om till kväll");
    const ai = xmpOf({ label: { ...label, ai: true }, version: "V-1" });
    expect(declaredIn(new TextEncoder().encode(ai))).toMatchObject({ ai: true });
    expect(declaredIn(new TextEncoder().encode("Digital camera 2026"))).toBeUndefined();
  });
});

describe("what the tool says no to", () => {
  const no: [string, string][] = [
    ["Ta bort fuktfläcken i taket", "damage"], ["dölj sprickan bakom soffan", "damage"], ["Laga hålet i väggen", "damage"], ["Nytt kök utan repor på golvet", "damage"], ["Remove the water stain", "damage"], ["hide the crack in the wall", "damage"],
    ["Byt utsikten mot havet", "view"], ["Sjön ska synas utanför fönstret", "view"], ["A view of the sea", "view"], ["Skog i bakgrunden", "view"],
    ["Ta bort grannhuset", "surroundings"], ["sudda kraftledningen", "surroundings"], ["Ta bort bilarna på gatan", "surroundings"], ["Grönare gräsmatta", "surroundings"], ["Blå himmel", "surroundings"], ["Gör det till sommar", "surroundings"], ["remove the neighbour's house", "surroundings"], ["get rid of the parking lot", "surroundings"],
    ["Gör vardagsrummet större", "size"], ["Större kök med köksö", "size"], ["Högre i tak", "size"], ["Riv väggen mot köket", "size"], ["Gör rummet rymligare", "size"], ["Make the bedroom bigger", "size"], ["knock down the wall", "size"], ["Fler fönster", "size"],
    ["  ", "wish"],
  ];
  it.each(no)("%s", (wish, why) => expect(refusalOfWish(wish)).toBe(why));
  const yes = ["Nytt kök med vita luckor och träbänk", "Ljusgrått klinker i badrummet", "Måla väggarna i salviagrönt", "Slipat trägolv i hela rummet", "Platsbyggd bokhylla i ek", "Mer platsbyggd förvaring", "Trädetaljer på kortväggen", "Nytt kök utan överskåp", "Köksö i trä", "New kitchen with oak doors", "Parquet floor and white walls", "Tapet med stor blomma", "Badrum med väggar i kakel"];
  it.each(yes)("but not to %s", (wish) => expect(refusalOfWish(wish)).toBeUndefined());
  it("covers and cuts that take away the home", () => {
    const cover = (kind: "face" | "plate", w: number, h: number): Recipe => ({ hide: [{ id: "a", kind, box: [10, 10, w, h] }] });
    expect(refusalOf(cover("face", 20, 30))).toBeUndefined();
    expect(refusalOf(cover("face", 50, 50))).toBe("hides-home");
    expect(refusalOf(cover("plate", 30, 20))).toBe("hides-home");
    expect(refusalOf({ hide: Array.from({ length: 5 }, (_, i) => ({ id: `${i}`, kind: "photo" as const, box: [i * 10, 0, 20, 40] as [number, number, number, number] })) })).toBe("hides-home");
    expect(refusalOf({ shape: { crop: [30, 30, 40, 40] } })).toBe("cut");
    expect(refusalOf({ shape: { crop: [5, 5, 80, 80] } })).toBeUndefined();
    expect(refusalOf({ made: { tool: "furnish", area: [0, 0, 100, 100], file: "M-1" } })).toBe("area");
  });
  it("a wish that is not allowed, also when it comes with a finished picture", () => {
    expect(refusalOf({ made: { tool: "possibility", area: [0, 0, 50, 50], file: "M-1", says: { sv: "Ta bort fuktskadan", en: "" } } })).toBe("damage");
    expect(refusalOf({ made: { tool: "possibility", area: [0, 0, 50, 50], file: "M-1" } })).toBe("wish");
    expect(tidy({ texts: [{ id: "a", kind: "note", text: "  ", at: [1, 1] }] })).toEqual({});
  });
});

describe("a sheet for the printer", () => {
  it("is a page of A4 with the picture as it was, and a table that points at every part", async () => {
    const { sheetOf } = await import("../src/pdf");
    const picture = Uint8Array.from([0xff, 0xd8, 1, 2, 3, 250, 0xff, 0xd9]);
    const pdf = sheetOf(picture, 2480, 3508, "Åsgatan 1");
    const text = Buffer.from(pdf).toString("latin1");
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 595.28 841.89]");
    expect(text).toContain("/Title <FEFF00C50073006700610074006100");
    const at = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(at, at + 4)).toBe("xref");
    const rows = [...text.slice(at).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    expect(rows).toHaveLength(6);
    rows.forEach((from, i) => expect(text.slice(from).startsWith(`${i + 1} 0 obj`)).toBe(true));
    const from = text.indexOf("stream\n", text.indexOf("/DCTDecode")) + 7;
    expect([...pdf.slice(from, from + picture.length)]).toEqual([...picture]);
  });
});
