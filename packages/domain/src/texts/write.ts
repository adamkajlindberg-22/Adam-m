import { AREA_NAMES, type AreaKey } from "../areas/near";
import { words } from "../pattern";
import { areaFacts, type Ground, type Proof } from "./ground";
import { figuresApart, sentencesOf } from "./check";

/** One sentence in both languages, with what it builds on. */
export interface Line {
  sv: string;
  en: string;
  proof: Proof[];
}
export type English = (swedish: string) => string | undefined;

const sv = new Intl.NumberFormat("sv-SE", { maximumFractionDigits: 1 });
const en = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const COUNT = {
  sv: ["noll", "ett", "två", "tre", "fyra", "fem", "sex", "sju", "åtta", "nio", "tio", "elva", "tolv"],
  en: ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"],
};
const count = (n: number, l: "sv" | "en") => COUNT[l][n] ?? (l === "sv" ? sv : en).format(n);
const cap = (t: string) => t.charAt(0).toLocaleUpperCase("sv") + t.slice(1);
/** What the municipality is called, which is not always its name with an s. */
const MUNICIPALITY: Record<AreaKey, string> = { taby: "Täby kommun", osteraker: "Österåkers kommun", vallentuna: "Vallentuna kommun", vaxholm: "Vaxholms stad", "upplands-vasby": "Upplands Väsby kommun" };
const HEATING: [RegExp, string, string][] = [
  [/fjärrvärme/i, "värms med fjärrvärme", "is heated by district heating"],
  [/bergvärme/i, "värms med bergvärme", "is heated by geothermal heat"],
  [/markvärme/i, "värms med markvärme", "is heated by a ground-source heat pump"],
  [/luftvärme|frånluft/i, "värms med luftvärmepump", "is heated by an air-source heat pump"],
];
const list = (all: string[], and: string) => (all.length > 1 ? `${all.slice(0, -1).join(", ")} ${and} ${all.at(-1)}` : (all[0] ?? ""));
const stop = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/** Lines that say something, each kept only when what it builds on is there. */
const line = (sv: string, en: string, ...proof: (Proof | undefined)[]): Line => ({ sv, en, proof: proof.filter((p): p is Proof => !!p) });
const some = (all: (Line | undefined | false | 0 | "")[]) => all.filter((l): l is Line => !!l);

/** "i centrala Vaxholm", "på Täljöhalvön". */
export function placeOf(g: Ground): { sv: string; en: string } | undefined {
  const { area, city, municipality } = g.home;
  const name = area ?? city ?? municipality;
  if (!name) return undefined;
  const central = /^(.+?)\s+(?:centralt|centrum|c)$/i.exec(name)?.[1];
  if (central) return { sv: `i centrala ${central}`, en: `in central ${central}` };
  const island = /(?:ön|holmen|udden|näset|halvön|sidan|landet)$/i.test(name);
  return { sv: `${island ? "på" : "i"} ${name}`, en: `${island ? "on" : "in"} ${name}` };
}
const roomsLike = (g: Ground, re: RegExp) => g.home.walk.filter((r) => re.test(r.label)).length;
const seen = (g: Ground, re: RegExp): Proof | undefined => {
  const s = g.seen.find((x) => words(re, "iu").test(x.text));
  return s && { kind: "picture", id: s.id, text: s.text };
};
const flat = (g: Ground) => !/villa|radhus|kedjehus|parhus|fritid/i.test(`${g.home.buildingType ?? ""} ${g.home.tenure ?? ""}`);

interface Feature extends Line {
  id: string;
}
/** What is worth putting in a headline, the strongest first. Only what a fact or a picture shows. */
function featuresOf(g: Ground): Feature[] {
  const { home } = g;
  const note = home.outdoorNote ?? "";

  const outdoor = (id: string, like: RegExp, one: [string, string], many: [string, string], has?: boolean): Feature[] => {
    const rooms = roomsLike(g, new RegExp(`^(?:${like.source})`, "i"));
    const pair = words(new RegExp(`\\b(?:dubbla|två)\\s+(?:\\w+\\s+)?(?:${like.source})`), "iu").test(note);
    const n = Math.max(rooms, pair ? 2 : 0);
    if (!n && !has) return [];
    const proof: Proof = rooms >= 1 && rooms === n ? { kind: "rooms", count: rooms } : { kind: "fact", key: "outdoorNote", value: note || true };
    return [{ id, sv: n > 1 ? `${count(n, "sv")} ${many[0]}` : one[0], en: n > 1 ? `${count(n, "en")} ${many[1]}` : `a ${one[1]}`, proof: [proof] }];
  };
  const picture = (id: string, re: RegExp, svText: string, enText: string): Feature[] => {
    const proof = seen(g, re);
    return proof ? [{ id, sv: svText, en: enText, proof: [proof] }] : [];
  };
  return [
    ...picture("fire", /öppen spis|kakelugn|braskamin/, "öppen spis", "an open fireplace"),
    ...outdoor("balcony", /balkong/i, ["balkong", "balcony"], ["balkonger", "balconies"], home.balcony),
    ...outdoor("patio", /uteplats|altan|terrass/i, ["uteplats", "patio"], ["uteplatser", "patios"], home.patio),
    ...picture("water", /utsikt[^.]*(?:vattnet|havet|sjön)/, "blick mot vattnet", "a glimpse of the water"),
  ];
}

const rounded = (km: number) => (km < 1 ? { sv: `${Math.round(km * 10) * 100} meter`, en: `${Math.round(km * 10) * 100} metres` } : { sv: `${sv.format(km)} kilometer`, en: `${en.format(km)} kilometres` });

export function headlines(g: Ground): Line[] {
  const { home } = g;
  const place = placeOf(g);
  if (!place) return [];
  const f = featuresOf(g);
  const [first, second] = f;
  const rooms = home.rooms;
  const beds = Number(/^\d+$/.exec(home.bedrooms ?? "")?.[0]) || undefined;
  const at = { kind: "fact", key: "area", value: home.area ?? home.city ?? home.municipality ?? "" } as const;
  const r = rooms ? ({ kind: "fact", key: "rooms", value: rooms } as const) : undefined;
  const a = home.livingArea ? ({ kind: "fact", key: "livingArea", value: home.livingArea } as const) : undefined;
  const size = rooms ? { sv: `${cap(count(rooms, "sv"))} rum`, en: `${cap(count(rooms, "en"))} room${rooms === 1 ? "" : "s"}` } : undefined;
  const outdoor = f.find((x) => x.id === "balcony" || x.id === "patio");
  return some([
    size && outdoor && line(`${size.sv} med ${outdoor.sv} ${place.sv}`, `${size.en} with ${outdoor.en} ${place.en}`, r, ...outdoor.proof, at),
    first && second && line(cap(`${first.sv} och ${second.sv} ${place.sv}`), cap(`${first.en} and ${second.en} ${place.en}`), ...first.proof, ...second.proof, at),
    a && beds && beds > 1 && line(`${sv.format(home.livingArea!)} kvadratmeter och ${count(beds, "sv")} sovrum ${place.sv}`, `${en.format(home.livingArea!)} square metres and ${count(beds, "en")} bedrooms ${place.en}`, a, { kind: "fact", key: "bedrooms", value: home.bedrooms! }, at),
    size && home.floor !== undefined && home.builtYear && flat(g) && line(`${size.sv} på våning ${home.floor} i ett hus från ${home.builtYear}`, `${size.en} on floor ${home.floor} of a building from ${home.builtYear}`, r, { kind: "fact", key: "floor", value: home.floor }, { kind: "fact", key: "builtYear", value: home.builtYear }),
    a && size && line(`${size.sv} på ${sv.format(home.livingArea!)} kvadratmeter ${place.sv}`, `${size.en} of ${en.format(home.livingArea!)} square metres ${place.en}`, r, a, at),
  ]);
}

/** A note is taken in Adam's own words, sentence by sentence, with the English that belongs to it. */
function fromNote(key: "outdoorNote" | "parkingNote" | "feeIncludes", text: string | undefined, english: English, pick: (sentence: string) => boolean, most: number): Line[] {
  if (!text) return [];
  const all = sentencesOf(text);
  const translated = sentencesOf(english(text) ?? "");
  // The first sentences belong together even when the rest are divided in another way.
  const inEnglish = (i: number, said: string) => {
    const other = translated[i]?.sentence;
    return other && (translated.length === all.length || (i === 0 && !figuresApart(said, other).length)) ? stop(cap(other)) : "";
  };
  return all
    .map(({ sentence }, i) => line(stop(cap(sentence)), inEnglish(i, sentence), { kind: "fact", key, value: sentence }))
    .filter((l) => pick(l.sv))
    .slice(0, most);
}

/** The text about the home, paragraph by paragraph. It says what is known and leaves the praise to whoever reads it. */
export function describe(g: Ground, english: English): Line[][] {
  const { home } = g;
  const place = placeOf(g);
  const { floor, floors, rooms, livingArea, builtYear, heating, association: brf } = home;
  const SIZES = ["", "etta", "tvåa", "trea", "fyra"];
  const what = rooms && flat(g) && SIZES[rooms] ? { sv: `en ${SIZES[rooms]}`, en: `a ${count(rooms, "en")}-room flat` } : flat(g) ? { sv: "en lägenhet", en: "a flat" } : { sv: "ett hus", en: "a house" };

  const beds = Number(/^\d+$/.exec(home.bedrooms ?? "")?.[0]) || roomsLike(g, /sovrum/i);
  const baths = roomsLike(g, /bad|dusch/i);
  const inside = [
    roomsLike(g, /hall|entré/i) && ["hall", "a hall"],
    roomsLike(g, /^kök/i) && ["kök", "a kitchen"],
    roomsLike(g, /vardagsrum/i) && ["vardagsrum", "a living room"],
    roomsLike(g, /allrum/i) && ["allrum", "one main room"],
    beds && !roomsLike(g, /allrum/i) && [beds > 1 ? `${count(beds, "sv")} sovrum` : "sovrum", beds > 1 ? `${count(beds, "en")} bedrooms` : "a bedroom"],
    baths && [baths > 1 ? `${count(baths, "sv")} badrum` : "badrum", baths > 1 ? `${count(baths, "en")} bathrooms` : "a bathroom"],
    roomsLike(g, /klädkammare/i) && ["klädkammare", "a walk-in wardrobe"],
  ].filter((x): x is [string, string] => !!x);
  const fire = seen(g, /öppen spis|kakelugn|braskamin/);
  const wash = seen(g, /tvättmaskin och torktumlare|tvättmaskin, torktumlare|tvättpelare/);
  const bath = seen(g, /badkar/);

  const warm = heating ? HEATING.find(([re]) => re.test(heating)) : undefined;
  const owns = brf?.ownsLand ? /^ja/i.test(brf.ownsLand) : false;
  const homes = brf?.homes;
  const fee = home.monthlyFee;
  const includes = fromNote("feeIncludes", home.feeIncludes, english, (s) => /ingår|inkl/i.test(s), 1).map((l) => ({ ...l, sv: l.sv.replace(/^Inkl\.?\s+/i, "I avgiften ingår "), en: l.en.replace(/^Incl\.?\s+/i, "The fee includes ") }));
  const parking = fromNote("parkingNote", home.parkingNote, english, (s) => /kr|mån|hyr|avgift|kostnad/i.test(s), 1);
  const outdoor = fromNote("outdoorNote", home.outdoorNote, english, () => true, 2);

  return [
    some([
      (place || livingArea) && line(`${home.address} är ${what.sv}${livingArea ? ` på ${sv.format(livingArea)} kvadratmeter` : ""}${place ? ` ${place.sv}` : ""}.`, `${home.address} is ${what.en}${livingArea ? ` of ${en.format(livingArea)} square metres` : ""}${place ? ` ${place.en}` : ""}.`, livingArea ? { kind: "fact", key: "livingArea", value: livingArea } : undefined, rooms ? { kind: "fact", key: "rooms", value: rooms } : undefined),
      flat(g) && floor !== undefined && line(`Den ligger på våning ${floor}${floors ? ` av ${floors}` : ""}${home.elevator === undefined ? "" : home.elevator ? ", och huset har hiss" : ", och huset har ingen hiss"}.`, `It is on floor ${floor}${floors ? ` of ${floors}` : ""}${home.elevator === undefined ? "" : home.elevator ? ", and the building has a lift" : ", and the building has no lift"}.`, { kind: "fact", key: "floor", value: floor }, home.elevator === undefined ? undefined : { kind: "fact", key: "elevator", value: home.elevator }),
    ]),
    some([
      inside.length > 1 && line(`Här finns ${list(inside.map((x) => x[0]), "och")}.`, `There is ${list(inside.map((x) => x[1]), "and")}.`, { kind: "rooms", count: home.walk.length }),
      fire && line("Vardagsrummet har en öppen spis.", "The living room has an open fireplace.", fire),
      wash ? line("Tvättmaskin och torktumlare finns i lägenheten.", "The flat has its own washing machine and tumble dryer.", wash) : bath && line("I badrummet finns badkar.", "The bathroom has a bathtub.", bath),
    ]),
    outdoor.length ? outdoor : some([home.balcony ? line("Lägenheten har balkong.", "The flat has a balcony.", { kind: "fact", key: "balcony", value: true }) : home.patio ? line("Bostaden har uteplats.", "The home has a patio.", { kind: "fact", key: "patio", value: true }) : undefined]),
    some([
      builtYear && line(`Huset byggdes ${builtYear}${warm ? ` och ${warm[1]}` : ""}.`, `The building dates from ${builtYear}${warm ? ` and ${warm[2]}` : ""}.`, { kind: "fact", key: "builtYear", value: builtYear }, warm ? { kind: "fact", key: "heating", value: heating! } : undefined),
      home.energyClass && line(`Energiklassen är ${home.energyClass}.`, `The energy class is ${home.energyClass}.`, { kind: "fact", key: "energyClass", value: home.energyClass }),
      brf?.name && homes && line(`${brf.name} har ${sv.format(homes)} lägenheter${owns ? " och äger marken" : ""}.`, `${brf.name} has ${en.format(homes)} flats${owns ? " and owns the land" : ""}.`, { kind: "fact", key: "association.homes", value: homes }),
    ]),
    some([fee && line(`Avgiften är ${sv.format(fee)} kronor i månaden.`, `The monthly fee is SEK ${en.format(fee)}.`, { kind: "fact", key: "monthlyFee", value: fee }), ...includes, ...parking]),
    some([stationLine(g) ?? boatLine(g), schoolLine(g)]),
  ].filter((p) => p.length);
}

const stationLine = (g: Ground): Line | undefined => {
  const s = g.stations.find((x) => x.kind === "train");
  return s && s.km < 5 ? line(`Närmaste tågstation är ${s.name}, ${rounded(s.km).sv} bort fågelvägen.`, `The nearest railway station is ${s.name}, ${rounded(s.km).en} away as the crow flies.`, { kind: "station", name: s.name, train: true, km: s.km }) : undefined;
};
const boatLine = (g: Ground): Line | undefined => {
  const boat = g.stations.find((x) => x.kind === "boat");
  return boat && boat.km < 3 ? line(`Till bryggan ${boat.name} är det ${rounded(boat.km).sv} fågelvägen.`, `It is ${rounded(boat.km).en} to the ${boat.name} pier as the crow flies.`, { kind: "station", name: boat.name, train: false, km: boat.km }) : undefined;
};
const nameOf = (school: string) => school.replace(/ (?:AB|F-\d|\d-\d)$/, "");
const schoolLine = (g: Ground): Line | undefined => {
  // One school can stand twice in the register, and schools for those with special needs are not what a reader takes "the nearest school" to be.
  const [a, b] = g.schools.filter((x, i, all) => x.km < 5 && !/anpassad|resurs|sär/i.test(x.name) && all.findIndex((y) => nameOf(y.name) === nameOf(x.name)) === i);
  const say = (x: typeof a, l: "sv" | "en") => `${nameOf(x!.name)}${x!.years ? ` (${x!.years.replace("-", "–")})` : ""}, ${rounded(x!.km)[l]} bort`.replace(/ bort$/, l === "sv" ? " bort" : " away");
  const proof = (x: typeof a): Proof | undefined => x && { kind: "school", name: x.name, years: x.years, km: x.km };
  return a && (b ? line(`Närmaste grundskolor är ${say(a, "sv")}, och ${say(b, "sv")}, båda fågelvägen.`, `The nearest schools are ${say(a, "en")}, and ${say(b, "en")}, both as the crow flies.`, proof(a), proof(b)) : line(`Närmaste grundskola är ${say(a, "sv")} fågelvägen.`, `The nearest school is ${say(a, "en")} as the crow flies.`, proof(a)));
};

/** The text about the area: Adam's own words about it when there are any, and what the registers say. */
export function describeArea(g: Ground, own?: { sv: string; en: string }): Line[][] {
  if (!g.area) return [];
  const name = AREA_NAMES[g.area];
  const people = areaFacts(g.area).metrics.find((m) => m.key === "population");
  const where = placeOf(g);
  const part = g.home.area && !g.home.area.toLowerCase().includes(name.toLowerCase());
  return [
    some([
      part && where && line(`${g.home.area} ligger i ${MUNICIPALITY[g.area]}.`, `${g.home.area} is in the municipality of ${name}.`, { kind: "fact", key: "municipality", value: name }),
      people && line(`I ${MUNICIPALITY[g.area]} bodde ${sv.format(people.value)} personer ${people.period}, enligt SCB.`, `The municipality of ${name} had ${en.format(people.value)} residents in ${people.period}, according to Statistics Sweden.`, { kind: "register", area: g.area, key: "population", value: people.value, period: people.period }),
    ]),
    own ? [line(own.sv, own.en, { kind: "adam" })] : [],
    some([stationLine(g), boatLine(g), schoolLine(g)]),
  ].filter((p) => p.length);
}

/** Short points, each one a fact. */
export function points(g: Ground): Line[] {
  const { home } = g;
  const of = (id: string) => featuresOf(g).find((f) => f.id === id);
  const plain = (f?: Feature) => f && line(cap(f.sv), cap(f.en.replace(/^an? /, "")), ...f.proof);
  const beds = Number(/^\d+$/.exec(home.bedrooms ?? "")?.[0]) || undefined;
  return some([
    beds && beds > 1 && line(`${cap(count(beds, "sv"))} sovrum`, `${cap(count(beds, "en"))} bedrooms`, { kind: "fact", key: "bedrooms", value: home.bedrooms! }),
    plain(of("balcony")),
    plain(of("patio")),
    plain(of("fire")),
    home.elevator && line("Hiss i huset", "Lift in the building", { kind: "fact", key: "elevator", value: true }),
    home.builtYear && home.builtYear >= g.year - 10 && line(`Byggt ${home.builtYear}`, `Built in ${home.builtYear}`, { kind: "fact", key: "builtYear", value: home.builtYear }),
    /^ja/i.test(home.association?.ownsLand ?? "") && line("Föreningen äger marken", "The association owns the land", { kind: "fact", key: "association.name", value: home.association?.name ?? true }),
  ]).slice(0, 6);
}
