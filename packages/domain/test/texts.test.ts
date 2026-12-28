import { describe as group, expect, it } from "vitest";
import { emptyLibrary, OWN, records, type Library, type Listing, type ListingOverride } from "../src/index";
import { checkText, cleanDraft, describe, describeArea, factSheet, figuresApart, groundOf, headlines, captionOf, points, sentencesOf, tagsOf, unsupported, without, type Why } from "../src/texts/index";

/** A home that does not exist, on a street that does not, near a real station. */
const listing: Listing = {
  id: "PROV-1", slug: "provgatan-7", sourceUrl: "", status: "coming", address: "Provgatan 7", area: "Vaxholm centralt", city: "Vaxholm", municipality: "Vaxholm",
  position: { lat: 59.4039, lng: 18.3342 }, monthlyFee: 4100, feeIncludes: "I avgiften ingår värme, vatten och ett förråd.", livingArea: 61, rooms: 3, bedrooms: "2", floor: 2, floors: 3, elevator: false, balcony: true,
  outdoorNote: "Balkong mot väster med kvällssol.", parkingNote: "Man kan hyra p-plats av föreningen. Avgiften är 350 kr/mån.", tenure: "Bostadsrätt", buildingType: "Flerbostadshus", builtYear: 1962, heating: "Fjärrvärme", energyClass: "D",
  association: { name: "Brf Prov 12", homes: 24, ownsLand: "Ja", renovations: "Stambyte 2009." }, highlights: [], description: [], areaTexts: [],
  media: [{ id: "A", kind: "photo", caption: "Vardagsrum med öppen spis" }, { id: "B", kind: "photo", caption: "Badrum med tvättmaskin" }, { id: "C", kind: "photo", caption: "Tak med bastu" }] as Listing["media"],
  documents: [], viewings: [],
};
const edit: ListingOverride = {
  id: "PROV-1",
  rooms: [{ id: "hall", label: "Hall", media: ["A"] }, { id: "kok", label: "Kök", media: ["A"] }, { id: "v", label: "Vardagsrum", media: ["A"] }, { id: "s", label: "Sovrum", media: ["A"] }, { id: "b", label: "Badrum", media: ["B"] }, { id: "bal", label: "Balkong", media: ["A"] }],
  altered: { C: { what: "ny bastu" } },
};
const library: Library = { ...emptyLibrary(), stores: [{ source: OWN, listings: [{ listing, hash: "", firstSeenAt: "", lastSeenAt: "", changedAt: "" }] } as unknown as Library["stores"][number]], edits: [edit] };
const ground = (extra: Partial<Listing> = {}) => {
  const [r] = records(library);
  return groundOf(library, { ...r!, stored: { ...r!.stored, listing: { ...listing, ...extra } } }, edit, {}, 2026);
};
const g = ground();
const one = (text: string, on = g) => checkText(text, on)[0]!;
const why = (text: string, on = g): (Why | undefined)[] => one(text, on).claims.filter((c) => c.state !== "supported").map((c) => c.why);

group("what a sales text claims", () => {
  it.each([
    "En trea på 61 kvm i Vaxholm.",
    "Tre rum och kök på våning 2 av 3.",
    "Två ljusa sovrum och ett badrum.",
    "Balkong mot väster med kvällssol.",
    "Vardagsrummet har öppen spis.",
    "Avgiften är 4 100 kr i månaden.",
    "Huset byggdes 1962 och värms med fjärrvärme.",
    "Stambytt badrum från 2009.",
    "Energiklassen är D.",
    "Brf Prov 12 har 24 lägenheter och äger marken.",
    "I avgiften ingår värme och vatten.",
    "Huset har ingen hiss.",
    "I kommunen bodde 11 636 personer 2025.",
  ])("finds support for: %s", (text) => expect(one(text).state).toBe("supported"));

  it.each<[string, Why]>([
    ["En ljus fyra med balkong.", "wrong"],
    ["Hela 72 kvm att trivas på.", "wrong"],
    ["Tre rymliga sovrum.", "wrong"],
    ["Hiss i huset.", "wrong"],
    ["Högst upp i huset.", "wrong"],
    ["P-plats ingår.", "wrong"],
    ["Avgiften är bara 3 900 kr.", "wrong"],
    ["Bredband ingår i avgiften.", "wrong"],
    ["Nybyggt och fräscht.", "wrong"],
    ["Bergvärme i huset.", "wrong"],
    ["Affären öppnar 2024.", "passed"],
    ["En säker investering.", "promise"],
    ["Vaxholm har runt 15 000 invånare.", "wrong"],
  ])("says what speaks against: %s", (text, reason) => {
    expect(one(text).state).toBe("against");
    expect(why(text)).toContain(reason);
  });

  it.each<[string, Why]>([
    ["Bastu i lägenheten.", "unknown"],
    ["Tåget tar 25 minuter till stan.", "time"],
    ["Nyrenoverat kök.", "condition"],
    ["Balkong i söderläge.", "sun"],
    ["Fri havsutsikt.", "view"],
    ["Föreningen har god ekonomi.", "economy"],
    ["Ett lugnt och tryggt område.", "opinion"],
    ["Ett av de populäraste kvarteren.", "ranking"],
    ["Här planeras 300 bostäder.", "plan"],
    ["Nära till Påhittade skolan.", "place"],
    ["Takhöjden är 2,9 meter.", "figure"],
    ["Bageriet ligger på gångavstånd.", "distance"],
  ])("asks for a source for: %s", (text, reason) => {
    expect(one(text).state).toBe("open");
    expect(why(text)).toContain(reason);
  });

  it("does not take a changed picture as proof", () => expect(why("Bastu finns.")).toEqual(["unknown"]));
  it("does not take the street number, the association's name or a date for claims", () => {
    expect(one("Välkommen till Provgatan 7!").claims).toEqual([]);
    expect(one("Sedan 2026-11-02 är Brf Prov 12 medlem.").claims.map((c) => c.words)).toEqual(["2026"]);
  });
  it("measures to the places it knows", () => {
    expect(one("Söderfjärdsskolan (F-6) ligger 300 meter bort.").state).toBe("supported");
    expect(why("Söderfjärdsskolan (F-9) ligger nära.")).toEqual(["wrong"]);
    expect(why("Det är 100 meter till Vaxö skola.")).toEqual(["wrong"]);
  });
  it("knows a figure only by what it counts", () => expect(why("Det är 350 meter till bageriet.")).toEqual(["figure"]));
  it("leaves words of praise alone", () => expect(one("Ett härligt vardagsrum med fin känsla.").claims).toEqual([]));
  it("says nothing about a fact that has been held back", () => {
    const held = groundOf(library, records(library)[0]!, { ...edit, hidden: [{ field: "monthlyFee", reason: { sv: "", en: "" } }] }, {}, 2026);
    expect(why("Avgiften är 4 100 kr i månaden.", held)).toEqual(["figure"]);
  });

  it("points at the words in the text", () => {
    const text = "Välkommen hit.\n\nHiss finns och 72 kvm yta.";
    for (const c of checkText(text, g).flatMap((x) => x.claims)) expect(text.slice(...c.at)).toBe(c.words);
  });
  it("divides at sentences and not at abbreviations", () => {
    expect(sentencesOf("Det tar ca. fem steg. Nästa mening! Rad\nny rad").map((s) => s.sentence)).toEqual(["Det tar ca. fem steg.", "Nästa mening!", "Rad", "ny rad"]);
  });

  it("lets Adam vouch for what has no source, but not for what a fact speaks against", () => {
    const vouch = { how: "Mätt på plats", at: "2026-12-01" };
    expect(checkText("Takhöjden är 2,9 meter.", g, { "Takhöjden är 2,9 meter.": vouch })[0]!.state).toBe("settled");
    expect(checkText("Hiss i huset.", g, { "Hiss i huset.": vouch })[0]!.state).toBe("against");
    expect(checkText("Takhöjden är 3,1 meter.", g, { "Takhöjden är 2,9 meter.": vouch })[0]!.state).toBe("open");
  });
  it("gathers what is left to look at", () => {
    const on = ground({ headline: "En ljus fyra", highlights: ["Öppen spis", "Bastu"] });
    expect(unsupported(on).map((u) => [u.key, u.checked.map((c) => c.sentence)])).toEqual([["headline", ["En ljus fyra"]], ["highlights", ["Bastu"]]]);
  });
  it("is quick enough to follow the typing", () => {
    const long = Array.from({ length: 40 }, () => "Vardagsrummet på 61 kvm har öppen spis, balkong i söderläge och 20 minuter till Täby centrum.").join(" ");
    const start = performance.now();
    checkText(long, g);
    expect(performance.now() - start).toBeLessThan(400);
  });
});

group("a draft from the facts", () => {
  const english = (s: string) => ({ "I avgiften ingår värme, vatten och ett förråd.": "The fee includes heating, water and a storage unit." })[s];
  it("only says what the check finds support for", () => {
    const lines = [...headlines(g), ...points(g), ...describe(g, english).flat(), ...describeArea(g).flat()];
    expect(lines.length).toBeGreaterThan(15);
    for (const l of lines) {
      expect(l.proof.length, l.sv).toBeGreaterThan(0);
      for (const c of checkText(l.sv, g)) expect(["supported", "plain"], c.sentence).toContain(c.state);
      if (l.en) expect(figuresApart(l.sv, l.en)).toEqual([]);
    }
  });
  it("puts the strongest first in the headline", () => expect(headlines(g).slice(0, 2).map((l) => l.sv)).toEqual(["Tre rum med balkong i centrala Vaxholm", "Öppen spis och balkong i centrala Vaxholm"]));
  it("leaves out what nobody has said", () => {
    const bare = ground({ livingArea: undefined, floor: undefined, balcony: undefined, outdoorNote: undefined, builtYear: undefined, heating: undefined, association: undefined, monthlyFee: undefined, feeIncludes: undefined, parkingNote: undefined, position: undefined, energyClass: undefined });
    const text = describe(bare, english).flat().map((l) => l.sv).join(" ");
    expect(text).not.toMatch(/undefined|NaN|våning|byggdes|Avgiften|kilometer|Energi/);
  });
  it("says how large a home is before anyone has written where it lies", () => {
    const nowhere = ground({ area: undefined, city: undefined, municipality: undefined });
    expect(describe(nowhere, english)[0]![0]!.sv).toMatch(/ är en trea på [\d,]+ kvadratmeter\.$/);
  });
  it("uses Adam's own words about the area", () => expect(describeArea(g, { sv: "Här går båten.", en: "The boat leaves here." }).flat().map((l) => l.sv)).toContain("Här går båten."));
});

group("a draft from a model", () => {
  it("gets the facts and none of the sales texts", () => {
    const sheet = factSheet(ground({ headline: "En dröm", description: ["Fantastisk utsikt."] }));
    expect(sheet).toContain("Boarea: 61");
    expect(sheet).toContain("Vardagsrum med öppen spis");
    expect(sheet).not.toMatch(/dröm|Fantastisk|bastu/);
  });
  it("loses every sentence that does not hold, in both languages", () => {
    const made = cleanDraft({ sv: "Tre rum på 61 kvadratmeter. Huset har hiss.\n\nTåget tar 20 minuter. Balkong mot väster.", en: "Three rooms of 61 square metres. The building has a lift.\n\nThe train takes 20 minutes. A balcony facing west." }, g);
    expect(made).toEqual({ sv: "Tre rum på 61 kvadratmeter.\n\nBalkong mot väster.", en: "Three rooms of 61 square metres.\n\nA balcony facing west.", removed: 2 });
  });
  it("gives no English rather than English that says more", () => {
    expect(cleanDraft({ sv: "Tre rum. Huset har hiss.", en: "Three rooms and a lift." }, g)).toEqual({ sv: "Tre rum.", en: "", removed: 1 });
  });
});

group("taking a sentence out", () => {
  it("takes its English with it when both are divided alike", () => {
    const sv = "Ett. Två.\n\nTre.";
    expect(without(sv, "One. Two.\n\nThree.", [5, 9])).toEqual({ sv: "Ett.\n\nTre.", en: "One.\n\nThree." });
    expect(without(sv, "One. Two.\n\nThree.", [11, 15])).toEqual({ sv: "Ett. Två.", en: "One. Two." });
    expect(without(sv, "One and two.\n\nThree.", [5, 9])).toEqual({ sv: "Ett.\n\nTre.", en: "One and two.\n\nThree." });
  });
});

group("the words under a post", () => {
  const words = { opening: "Snart till salu", headline: "Tre rum med balkong i centrala Vaxholm", url: "https://example.com/bostader/provgatan-7", signed: ["Adam Prov, Mäklarringen Prov", "070-000 00 00"] };
  it("says what is known and signs it", () => {
    expect(captionOf(g.home, "sv", words).replace(/\u00a0/g, " ")).toBe(
      ["Snart till salu: Provgatan 7, Vaxholm centralt, Vaxholm", "Tre rum med balkong i centrala Vaxholm", "3 rum, 61 m²\nVåning 2 av 3\nAvgift 4 100 kr/mån\nByggår 1962\nEnergiklass D", "Se hela bostaden: https://example.com/bostader/provgatan-7", "Adam Prov, Mäklarringen Prov\n070-000 00 00", "#vaxholm #bostadsrätt #tillsalu #mäklarringen"].join("\n\n"),
    );
  });
  it("leaves out what nobody knows", () => {
    const bare = ground({ monthlyFee: undefined, floor: undefined, builtYear: undefined, energyClass: undefined, price: undefined }).home;
    const text = captionOf(bare, "sv", { opening: "Till salu", signed: ["Adam Prov"] });
    expect(text).not.toMatch(/Pris|Avgift|Våning|Byggår|Energiklass|undefined|Se hela/);
  });
  it("tells no price and does not say for sale once the home is sold", () => {
    const sold = ground({ status: "sold", price: 3_000_000 }).home;
    expect(captionOf(sold, "en", { ...words, opening: "Sold" })).not.toMatch(/3,000,000|Price|Monthly fee/);
    expect(tagsOf(sold)).not.toContain("#tillsalu");
  });
  it("makes nothing up that the check does not hold", () => {
    const facts = captionOf(g.home, "sv", words).split("\n\n")[2]!;
    expect(checkText(facts, g).filter((c) => c.state === "against")).toEqual([]);
  });
});
