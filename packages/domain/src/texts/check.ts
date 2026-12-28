import { figuresIn, isKnown, type Figure } from "../figures";
import { factOf, FACT_KEYS, factSpec, type FactKey } from "../listings/facts";
import type { Vouch } from "../listings/types";
import { words } from "../pattern";
import { areaFacts, SALES, type Ground, type Proof } from "./ground";

/** Why a claim is marked. The page has a sentence for each. */
export type Why =
  | "wrong" // a fact says otherwise
  | "passed" // speaks of what is to come in a year that has been
  | "promise" // promises what nobody can promise
  | "unknown" // nothing says so
  | "figure"
  | "time"
  | "distance"
  | "view"
  | "sun"
  | "condition"
  | "economy"
  | "opinion"
  | "ranking"
  | "plan"
  | "place";

export interface Claim {
  /** From and to in the text. */
  at: [number, number];
  words: string;
  state: "supported" | "open" | "against";
  why?: Why;
  proof?: Proof;
}
export interface Checked {
  sentence: string;
  at: [number, number];
  claims: Claim[];
  /** `settled` is when Adam vouches for all that has no source. What a fact speaks against, he cannot vouch for. */
  state: "plain" | "supported" | "open" | "against" | "settled";
  vouch?: Vouch;
}

const ABBREVIATED = /(?:^|\s)(?:\d+|kl|ca|t\.?ex|bl\.?a|m\.?m|dvs|etc|nr|osv|resp|inkl|exkl|incl|excl|approx|e\.g|st|kvm|min)\.$/i;
/** Every sentence with its place in the text. A line of its own is a sentence, with or without a full stop. */
export function sentencesOf(text: string): { sentence: string; at: [number, number] }[] {
  const found: { sentence: string; at: [number, number] }[] = [];
  let from = 0;
  const keep = (to: number) => {
    const raw = text.slice(from, to);
    const sentence = raw.trim();
    if (sentence) {
      const start = from + raw.indexOf(sentence);
      found.push({ sentence, at: [start, start + sentence.length] });
    }
    from = to;
  };
  for (const m of text.matchAll(/[.!?]+[”"')]*(?=\s|$)|\n+/g)) {
    const end = m.index + m[0].length;
    if (!m[0].startsWith("\n") && ABBREVIATED.test(text.slice(from, end)) && /^\s+\p{Ll}/u.test(text.slice(end))) continue;
    keep(end);
  }
  keep(text.length);
  return found;
}

const COUNT: Record<string, number> = { en: 1, ett: 1, två: 2, dubbla: 2, tre: 3, trippla: 3, fyra: 4, fem: 5, sex: 6, sju: 7, åtta: 8, nio: 9, tio: 10 };
/** Up to two describing words between a number and what it counts. "En fyra med balkong" does not count four balconies. */
const DESCRIBED = "(?:(?!(?:med|och|till|på|i|av|samt|mot|från|vid)\\b)\\w+\\s+){0,2}";
const NUM = "(\\d+|en|ett|två|dubbla|tre|trippla|fyra|fem|sex|sju|åtta|nio|tio)";
const numberOf = (s: string) => COUNT[s.toLowerCase()] ?? Number(s.replace(",", "."));
const ORDINAL: Record<string, number> = { första: 1, andra: 2, tredje: 3, fjärde: 4, femte: 5, sjätte: 6, sjunde: 7, åttonde: 8 };
const SIZE: Record<string, number> = { etta: 1, ettan: 1, tvåa: 2, tvåan: 2, trea: 3, trean: 3, fyran: 4, femma: 5, femman: 5 };

/** The places with a name in a piece of text, the last named first. */
function namedIn(text: string, g: Ground): { km: number; at: number; proof: Proof }[] {
  const joined = plain(text);
  const lastOf = (re: RegExp) => [...text.matchAll(re)].at(-1)?.index ?? -1;
  return [
    ...g.stations.map((x) => ({ km: x.km, at: lastOf(words(new RegExp(`\\b${x.name.replace(/[^\p{L}\p{N} ]/gu, ".")}s?\\b(?! (?:centrum|handelsplats|c\\b))`), "giu")), proof: { kind: "station", name: x.name, train: x.kind === "train", km: x.km } as Proof })),
    ...g.places.map((x) => ({ km: x.km, at: lastOf(words(new RegExp(`\\b${x.name.replace(/[^\p{L}\p{N} ]/gu, ".")}`), "giu")), proof: { kind: "place", name: x.name, km: x.km } as Proof })),
    // Measured in the joined text, where a school is found however its name is put together, so its place there is only roughly right.
    ...g.schools.map((x) => ({ km: x.km, at: schoolRoot(x.name).length > 2 && /skol/i.test(text) ? Math.round((joined.lastIndexOf(schoolRoot(x.name)) / joined.length) * text.length) : -1, proof: { kind: "school", name: x.name, years: x.years, km: x.km } as Proof })),
  ]
    .filter((x) => x.at >= 0)
    .sort((a, b) => b.at - a.at);
}

/** What a rule finds out about one place in a sentence. Nothing means that the rule has no say. */
type Verdict = { state: Claim["state"]; why?: Why; proof?: Proof } | undefined;
interface Rule {
  finds: RegExp;
  say(m: RegExpExecArray, sentence: string, g: Ground): Verdict;
}
const rule = (finds: RegExp, say: Rule["say"], flags = "giu"): Rule => ({ finds: words(finds, flags), say });

const ok = (proof: Proof): Verdict => ({ state: "supported", proof });
const open = (why: Why = "unknown", proof?: Proof): Verdict => ({ state: "open", why, ...(proof ? { proof } : {}) });
const wrong = (proof: Proof): Verdict => ({ state: "against", why: "wrong", proof });
const fact = (key: FactKey, value: string | number | boolean): Proof => ({ kind: "fact", key, value });

/** The sentence of a longer note that speaks of the thing. */
const partOf = (text: string, re: RegExp) => sentencesOf(text).find(({ sentence }) => re.test(sentence))?.sentence ?? text;
const noted = (g: Ground, re: RegExp, keys?: FactKey[]): Proof | undefined => {
  const n = g.notes.find((x) => (!keys || keys.includes(x.key)) && re.test(x.text));
  return n && fact(n.key, partOf(n.text, re));
};
const seen = (g: Ground, re: RegExp): Proof | undefined => {
  const s = g.seen.find((x) => re.test(x.text));
  return s && { kind: "picture", id: s.id, text: s.text };
};
const re = (source: string) => words(new RegExp(source), "iu");
const notedOrSeen = (source: string) => (_m: RegExpExecArray, _s: string, g: Ground) => {
  const proof = noted(g, re(source)) ?? seen(g, re(source));
  return proof ? ok(proof) : open();
};
const equals = (key: FactKey, said: number, g: Ground): Verdict => {
  const value = factOf(g.home, key);
  if (value === undefined) return open();
  const known = typeof value === "string" ? [...value.matchAll(/\d+/g)].map(Number) : [Number(value)];
  return known.includes(said) ? ok(fact(key, value as string | number)) : wrong(fact(key, value as string | number));
};
const roomsLike = (g: Ground, source: string) => g.home.walk.filter((r) => re(source).test(r.label)).length;

const plain = (s: string) => s.toLocaleLowerCase("sv").replace(/[^\p{L}\p{N}]/gu, "");
const INCLUDED = /ingår|inkluder|utan extra kostnad/i;
const COSTS = /\d\s*(?:kr|:-|\/\s?mån)|kostnad|hyrs ut|att hyra/i;
/** In a straight line. Up to the first is within walking distance, beyond the second is not, and between them only Adam can say. */
const WALK = { sure: 1.5, never: 2.5 };
const NEAR = 3;
/** "Södervikskolan AB" and "Söderviksskolan" are one school. */
const schoolRoot = (n: string) => plain(n).replace(/skolan?.*$/, "").replace(/s$/, "");

const RULES: Rule[] = [
  rule(/(\d+(?:[.,]\d+)?)\s*(?:kvm|m²|m2|kvadratmeter|kvadrat)\b/, (m, s, g) => {
    const before = s.slice(Math.max(0, m.index - 45), m.index);
    const said = numberOf(m[1]!);
    if (g.home.livingArea === said) return ok(fact("livingArea", said));
    if (/per\s*$/i.test(before) || words(/balkong|altan|terrass|uteplats|förråd|tomt|sovrum|vardagsrum|kök|trädäck|källare|biarea/, "iu").test(before)) return open("figure");
    return g.home.livingArea ? wrong(fact("livingArea", g.home.livingArea)) : open("figure");
  }),
  rule(new RegExp(`\\b${NUM}\\s+rum(?:\\s+och\\s+kök)?\\b`), (m, _s, g) => equals("rooms", numberOf(m[1]!), g)),
  rule(/\b(etta|ettan|tvåa|tvåan|trea|trean|fyran|femma|femman)\b/, (m, _s, g) => equals("rooms", SIZE[m[1]!.toLowerCase()]!, g)),
  rule(/\ben\s+(?:(?!av\b)\w+\s+){0,2}fyra\b(?!\s+(?:rum|sovrum|av))/, (_m, _s, g) => equals("rooms", 4, g)),
  rule(/\b(\d):an?\b/, (m, _s, g) => equals("rooms", Number(m[1]), g)),
  rule(new RegExp(`\\b${NUM}\\s+${DESCRIBED}sovrum\\b`), (m, _s, g) => equals("bedrooms", numberOf(m[1]!), g)),
  rule(new RegExp(`\\b${NUM}\\s+${DESCRIBED}(?:badrum|duschrum)\\b`), (m, _s, g) => {
    const count = roomsLike(g, "bad|dusch|wc|toalett");
    return !count ? open() : numberOf(m[1]!) === count ? ok({ kind: "rooms", count }) : open("unknown", { kind: "rooms", count });
  }),
  rule(new RegExp(`\\b(?:${NUM}\\s+${DESCRIBED})?(balkong|uteplats|altan|terrass|takterrass)\\w*`), (m, s, g) => {
    const said = m[1] ? numberOf(m[1]) : undefined;
    const balcony = /^balk/i.test(m[2]!);
    if (/^takt/i.test(m[2]!)) return notedOrSeen("takterrass")(m, s, g);
    const like = balcony ? "balkong" : "uteplats|altan|terrass";
    // "Bedroom with a balcony" is a room beside a balcony that is counted by itself.
    const note = noted(g, re(like), ["outdoorNote"]);
    const rooms = roomsLike(g, `^(?:${like})`);
    if (said && said > 1) {
      if (rooms === said) return ok({ kind: "rooms", count: rooms });
      return note && note.kind === "fact" && re(`\\b(?:dubbla|två|${said})\\s+(?:\\w+\\s+)?(?:${like})`).test(String(note.value)) ? ok(note) : open("unknown", note);
    }
    const key = balcony ? "balcony" : "patio";
    if (g.home[key]) return ok(note ?? fact(key, true));
    if (note) return ok(note);
    if (rooms) return ok({ kind: "rooms", count: rooms });
    const shared = noted(g, re(like));
    return shared ? ok(shared) : g.home[key] === false ? wrong(fact(key, false)) : open();
  }),
  rule(/\b(?:(ingen|inte någon|utan|saknar)\s+)?hiss(?:en)?\b/, (m, _s, g) => (g.home.elevator === undefined ? open() : g.home.elevator !== !!m[1] ? ok(fact("elevator", g.home.elevator)) : wrong(fact("elevator", g.home.elevator)))),
  rule(/\b(första|andra|tredje|fjärde|femte|sjätte|sjunde|åttonde)\s+våning\w*/, (m, _s, g) => equals("floor", ORDINAL[m[1]!.toLowerCase()]!, g)),
  rule(/\bvåning\s+(\d+)(?:\s+av\s+(\d+))?\b/, (m, _s, g) => (m[2] && g.home.floors !== undefined && g.home.floors !== Number(m[2]) ? wrong(fact("floors", g.home.floors)) : equals("floor", Number(m[1]), g))),
  rule(/\b(?:översta våningen|högst upp|bottenvåning\w*|markplan)\b/, (m, _s, g) => {
    const { floor, floors } = g.home;
    if (floor === undefined) return open();
    const top = /^(?:ö|h)/i.test(m[0]);
    return (top ? floor === floors : floor <= 1) ? ok(fact("floor", floor)) : top && floors === undefined ? open() : wrong(fact("floor", floor));
  }),
  rule(/\benergiklass(?:en)?\s+(?:är\s+)?([a-g])\b/, (m, _s, g) => (!g.home.energyClass ? open() : g.home.energyClass === m[1]!.toUpperCase() ? ok(fact("energyClass", g.home.energyClass)) : wrong(fact("energyClass", g.home.energyClass)))),
  rule(/\b(fjärrvärme|bergvärme|markvärme|luftvärme)\w*/, (m, _s, g) => (!g.home.heating ? open() : re(m[1]!.toLowerCase()).test(g.home.heating) || g.home.heating.toLowerCase().includes(m[1]!.toLowerCase().slice(0, 5)) ? ok(fact("heating", g.home.heating)) : wrong(fact("heating", g.home.heating)))),

  rule(/\b(laddplats|laddbox|laddstolp|elbil)\w*/, (m, s, g) => notedOrSeen("ladd|elbil")(m, s, g)),
  rule(/\b(?:p-plats|parkering|garage|carport)\w*/, (_m, s, g) => {
    const like = re("p-?plats|parkering|garage|carport");
    if (!INCLUDED.test(s)) {
      const proof = noted(g, like) ?? seen(g, like);
      return proof ? ok(proof) : open();
    }
    const inFee = noted(g, like, ["feeIncludes"]);
    if (inFee) return ok(inFee);
    const costs = noted(g, COSTS, ["parkingNote"]);
    return costs ? wrong(costs) : open("unknown", noted(g, like, ["parkingNote"]));
  }),
  rule(/\bförråd\w*|\b(?:vinds|källar)förråd\w*/, notedOrSeen("förråd")),
  // What the fee covers is held against the fact about it, thing by thing.
  rule(/\b(?:hushållsel|värme|varmvatten|kallvatten|vatten|bredband|internet|fiber|tv|kabel-tv|sophämtning)\b/, (m, s, g) => {
    if (!/avgift/i.test(s) || !INCLUDED.test(s)) return undefined;
    const like = { internet: "internet|bredband", bredband: "internet|bredband", fiber: "fiber|internet|bredband", vatten: "vatten", "kabel-tv": "tv", tv: "tv" }[m[0].toLowerCase()] ?? m[0];
    const proof = noted(g, new RegExp(like, "i"), ["feeIncludes"]);
    return proof ? ok(proof) : g.home.feeIncludes ? wrong(fact("feeIncludes", g.home.feeIncludes)) : open();
  }),
  rule(/\b(?:öppen spis|öppna spisen|kakelugn|braskamin|eldstad|kamin)\w*/, notedOrSeen("spis\\b(?!fläkt)|kakelugn|kamin|eldstad")),
  rule(/\b(tvättmaskin|torktumlare|tvättpelare|diskmaskin|induktionshäll|badkar|dusch|barbord|köksö|klädkammare|walk-in|bastu|golvvärme|skjutdörr|garderob|platsbygg|takfönster|stuckatur|kakel|klinker|parkett|paviljong|gym)\w*/, (m, s, g) => notedOrSeen(/^(?:tvättm|torkt)/i.test(m[1]!) ? `${m[1]!.toLowerCase()}|tvättpelare` : m[1]!.toLowerCase())(m, s, g)),
  rule(/\bhelkakla\w*|\btvättmöjlighet\w*/, (m, s, g) => notedOrSeen(/^hel/i.test(m[0]) ? "helkakl" : "tvätt")(m, s, g)),
  // Names of makers are capitalised, and nothing but a receipt or the thing itself proves them.
  rule(/\b(?:samsung|bosch|siemens|miele|electrolux|marbodal|ballingslöv|gaggenau|smeg|husqvarna|ikea|kvik|hth)\b/, (m, s, g) => notedOrSeen(m[0].toLowerCase())(m, s, g)),
  rule(/\btakhöjd\w*|\bhögt i tak\b/, (m, s, g) => notedOrSeen("takhöjd|högt i tak")(m, s, g)),

  rule(/\b(?:(havs|sjö|vatten|hamn)(?:utsikt|glimt|utblick)\w*|utsikt\w*|utblick\w*)(?:\s+(?:\w+\s+){0,3}(havet|hav|sjön|sjö|vattnet|vatten|hamnen)\b)?/, (m, _s, g) => {
    const water = !!(m[1] ?? m[2]);
    const like = water ? "(?:utsikt|utblick)[^.]*(?:hav|sjö|vatten|vattnet|hamn)|(?:havs|sjö)(?:utsikt|glimt)" : "utsikt|utblick";
    const proof = noted(g, re(like), ["outdoorNote"]) ?? seen(g, re(like));
    return proof ? ok(proof) : open("view");
  }),
  rule(/\binsynsskydd\w*|\binsynsfri\w*/, () => open("view")),
  rule(/\b(söder|väster|öster|norr|syd|väst|öst|nord)\w*(?:läge|vänd|sol)\w*|\b(kvälls|morgon|eftermiddags|förmiddags)-?\s?sol\w*|\bsolläge\w*|\bsol\s+(?:hela|från|större delen)\b|\beftermiddag\s*-?\s*och\s+kvällssol/, (m, _s, g) => {
    const roots = [...m[0].toLowerCase().matchAll(/söder|väster|öster|norr|kväll|morgon|eftermiddag|förmiddag/g)].map((x) => x[0]);
    const about = g.notes.find((n) => n.key === "outdoorNote");
    const proof = about && (roots.length ? roots.every((r) => about.text.toLowerCase().includes(r)) : /sol/i.test(about.text)) ? fact("outdoorNote", about.text) : undefined;
    return proof ? ok(proof) : open("sun");
  }),

  rule(/\b(?:nybygg|nyproduc|nyproduktion)\w*|\bmodernt bygg\w*/, (_m, _s, g) => {
    const { builtYear } = g.home;
    return !builtYear ? open("condition") : builtYear >= g.year - 5 ? ok(fact("builtYear", builtYear)) : wrong(fact("builtYear", builtYear));
  }),
  rule(/\b(?:stambyt|stambytt)\w*/, (_m, _s, g) => {
    const proof = noted(g, re("stam(?:bytt?|mar bytt|renover)"), ["renovations", "association.renovations", "association.about"]);
    return proof ? ok(proof) : open("condition");
  }),
  rule(/\b(?:ny|hel|total|smakfullt |varsamt |genomgående )?renover\w*|\bombygg\w*|\bnymålad\w*|\bnyinstallera\w*|\bny(?:a|tt)?\s+(?:kök|badrum|golv|vitvaror|fönster|induktionshäll|bänkskiva)\b|\b(?:fint|gott|mycket gott|topp|ny)\s?skick\b/, (_m, s, g) => {
    const house = words(/förening|huset|tak|trapphus|tvättstuga|fasad|fönster/, "iu").test(s);
    const proof = g.home.renovations ? fact("renovations", g.home.renovations) : house ? noted(g, re("renover|byt"), ["association.renovations"]) : undefined;
    return proof ? ok(proof) : open("condition");
  }),

  rule(/\b(?:värdeökning\w*|öka i värde|stiga i värde|(?:säker|bra|trygg) investering|garanter\w+)\b/, () => ({ state: "against", why: "promise" })),
  rule(/\b(?:stabil|god|stark|sund|fin|välskött|skuldfri|positiv)\w*\s+(?:\w+\s+){0,2}(?:ekonomi|förening|inkomst|belåning)\w*|\bekonomi\w*\s+(?:är|ser)\b|\binkomster\b|\blåg\w*\s+(?:månads)?(?:avgift|belåning|skuld)\w*|\bvälskött\w*\s+förening\w*/, (_m, _s, g) => {
    const y = g.report?.years[0];
    return open("economy", y && { kind: "report", year: y.year, ...(y.debtPerOwnedArea ?? y.debtPerArea ? { debt: y.debtPerOwnedArea ?? y.debtPerArea } : {}), ...(y.savingPerArea ? { saving: y.savingPerArea } : {}) });
  }),
  rule(/\b(?:äger|friköpt)\s+(?:\w+\s+)?mark\w*|\bfriköpt\w*|\btomträtt\w*/, (m, _s, g) => {
    const owns = g.home.association?.ownsLand;
    const yes = owns === undefined ? undefined : /^ja/i.test(owns);
    return yes === undefined ? open() : yes !== /^tomt/i.test(m[0]) ? ok(fact("association.name", g.home.association!.name ?? owns!)) : open("unknown");
  }),
  rule(/\b(\d+)\s+(?:lägenheter|bostadsrätter|bostäder)\b/, (m, s, g) => (/förening|huset|brf|hsb/i.test(s) ? equals("association.homes", Number(m[1]), g) : undefined)),

  rule(new RegExp(`\\b(?:ca\\.?\\s+|cirka\\s+|drygt\\s+|knappt\\s+)?(?:${NUM}|ett par|några|en kvart|en halvtimme)\\s*(?:-|–|till)?\\s*(?:\\d+\\s*)?(?:min\\b|minut\\w*|timm\\w*)`), () => open("time")),
  rule(/\bförskol\w*/, () => open("place")),
  // A school that is named is looked up, with its distance as the crow flies.
  rule(
    /\b[A-ZÅÄÖ][a-zåäöé]+(?: [A-ZÅÄÖ][a-zåäöé]+)? ?skolan?\b/,
    (m, _s, g) => {
      if (/(?:hög|för|fri|grund|låg|mellan|högstadie|musik)skola/i.test(m[0])) return undefined;
      const school = g.schools.find((x) => schoolRoot(x.name) === schoolRoot(m[0]));
      return school ? ok({ kind: "school", name: school.name, years: school.years, km: school.km }) : open("place");
    },
    "gu",
  ),
  // The years belong to the school that was named last before them.
  rule(/\b(?:åk\.?\s*)?(f|\d)\s?[-–]\s?(\d)\b(?!\s*(?:kr|m|%))|\bårskurs\s(\d)\s(?:till|och)\s(\d)\b/, (m, s, g) => {
    const before = plain(s.slice(0, m.index));
    const named = g.schools.map((x) => ({ x, i: schoolRoot(x.name).length > 2 ? before.lastIndexOf(schoolRoot(x.name)) : -1 })).filter((y) => y.i >= 0).sort((a, b) => b.i - a.i);
    // One school can stand twice in the register, once for the younger and once for all.
    const same = named.filter((y) => y.i === named[0]!.i && y.x.years).map((y) => y.x);
    const said = plain(`${m[1] ?? m[3]}${m[2] ?? m[4]}`);
    const at = same.find((x) => plain(x.years!) === said) ?? same[0];
    if (!at) return /skol/i.test(s) ? open("place") : undefined;
    const proof: Proof = { kind: "school", name: at.name, years: at.years, km: at.km };
    return plain(at.years!) === said ? ok(proof) : wrong(proof);
  }),
  rule(/\b(?:gångavstånd|promenadavstånd|stenkast|runt hörnet|precis vid|alldeles intill|intill|närhet(?:en)?|nära|närliggande|närbeläg\w*)\b/, (m, s, g) => {
    const walk = !/^när/i.test(m[0]);
    // The longest name first, so that a shopping centre is not taken for the station with the same name.
    const named = [...g.places].sort((a, b) => b.name.length - a.name.length).find((x) => words(new RegExp(`\\b${x.name.replace(/[^\p{L}\p{N} ]/gu, ".")}s?\\b(?! (?:centrum|handelsplats|c\\b))`), "iu").test(s));
    const school = g.schools.find((x) => schoolRoot(x.name).length > 3 && plain(s).includes(`${schoolRoot(x.name)}s`.replace(/ss$/, "s")) && /skola/i.test(s));
    const kind = !named && !school;
    const station = kind && words(/\b(?:roslagsban|pendeltåg|tågstation|station|kommunikation)\w*/, "iu").test(s) ? g.stations.find((x) => x.kind === "train") : undefined;
    const nearestSchool = kind && /\b(?:grund)?skol(?:a|or|an)\b/i.test(s) ? g.schools[0] : undefined;
    const at = named ?? school ?? station ?? nearestSchool;
    if (!at) return open("distance");
    const proof: Proof = station ? { kind: "station", name: station.name, train: true, km: station.km } : at === named ? { kind: "place", name: at.name, km: at.km } : { kind: "school", name: at.name, years: (at as { years?: string }).years, km: at.km };
    if (at.km <= (walk ? WALK.sure : NEAR)) return ok(proof);
    return walk && at.km > WALK.never ? { state: "against", why: "wrong", proof } : open("distance", proof);
  }),
  // A distance to somewhere named is measured. Said as the way one goes, it can only be longer than the straight line.
  rule(/\b(\d+(?:[.,]\d+)?)\s*(km|kilometer|m|meter)\b(?!\s*(?:tak|i tak|bred|hög|lång|stor))/, (m, s, g) => {
    const said = numberOf(m[1]!) * (/^k/i.test(m[2]!) ? 1 : 0.001);
    const before = s.slice(0, m.index);
    const at = [...namedIn(before, g), ...namedIn(s.slice(m.index), g)].at(0);
    if (!at) return undefined;
    const rounding = said < 1 ? 0.06 : 0.06 * said + 0.05;
    if (Math.abs(said - at.km) <= rounding) return ok(at.proof);
    return said < at.km - rounding || /fågelväg/i.test(s) ? wrong(at.proof) : open("distance", at.proof);
  }),
  rule(/\b(?:bor|bodde)\s+(?:[a-zåäö]+\s+)?(\d[\d\s]*\d)\s+(?:personer|invånare)(?:\s+(?:år\s+)?\d{4})?\b|\b(\d[\d\s]*\d)\s+invånare(?:\s+(?:år\s+)?\d{4})?\b/, (m, _s, g) => {
    const known = g.area && areaFacts(g.area).metrics.find((x) => x.key === "population");
    if (!known) return open("figure");
    const proof: Proof = { kind: "register", area: g.area!, key: "population", value: known.value, period: known.period };
    return Math.abs(Number((m[1] ?? m[2])!.replace(/\D/g, "")) / known.value - 1) < 0.03 ? ok(proof) : { state: "against", why: "wrong", proof };
  }),

  rule(/\b(?:trygg|tryggt|trygga|säkert|säkra|lugn|lugnt|lugna|tyst|tysta|rofylld\w*|barnvänlig\w*|familjevänlig\w*|störningsfri\w*)\b/, () => open("opinion")),
  rule(/\b(?:bäst\w*|populär\w*|finaste|största|högsta|lägsta|mest|vackraste|eftertrakta\w*|attraktiv\w*|sällsynt\w*|unikt? tillfälle|en av (?:de|stadens|områdets)|ovanligt)\b/, () => open("ranking")),
  rule(/\b(?:planeras|ska byggas|kommer att byggas|byggs|öppnar|kommer att öppna|framtida)\b/, (_m, s, g) => {
    const years = [...s.matchAll(/\b(20\d\d)\b/g)].map((y) => Number(y[1]));
    return years.length && Math.max(...years) < g.year ? { state: "against", why: "passed" } : open("plan");
  }),
];

const MONEY = FACT_KEYS.filter((k) => factSpec(k).kind === "money");
/** What a figure counts: the word after it. 500 metres is not proved by 500 kronor. */
const countsOf = (text: string, f: Figure, raw: string) => (f.unit ? f.unit : (/^\s*(\p{L}{1,4})/u.exec(text.slice(f.at + raw.length))?.[1] ?? "").toLowerCase());
const rawOf = (text: string, f: Figure) => /^(?:[\d.,\u00a0\u202f ]*\d|\p{L}+)(?:\s?(?:miljon(?:er)?|miljard(?:er)?|tusen|mkr|tkr)\b)?/u.exec(text.slice(f.at))?.[0] ?? "";
const isYear = (f: Figure, raw: string) => !f.unit && f.value >= 1850 && f.value < 2100 && /^\d{4}$/.test(raw);
interface Known {
  figure: Figure;
  counts: string;
  proof: Proof;
}
/** Every figure that the facts and their notes hold, with where it stands. */
function knownFigures(g: Ground): Known[] {
  const { home, report, notes } = g;
  return [
    ...MONEY.flatMap((k) => (typeof factOf(home, k) === "number" ? [{ figure: { value: factOf(home, k) as number, step: 1, at: 0, unit: "money" as const }, counts: "money", proof: fact(k, factOf(home, k) as number) }] : [])),
    ...(report?.years ?? []).flatMap((y) => Object.entries(y).flatMap(([k, value]) => (k === "year" || typeof value !== "number" ? [] : [{ figure: { value, step: 1, at: 0 }, counts: "money", proof: { kind: "report", year: y.year } as Proof }]))),
    ...notes.flatMap(({ key, text }) =>
      sentencesOf(text).flatMap(({ sentence }) =>
        figuresIn(sentence).map((figure) => {
          const raw = rawOf(sentence, figure);
          return { figure, counts: isYear(figure, raw) ? "year" : countsOf(sentence, figure, raw), proof: fact(key, sentence) };
        }),
      ),
    ),
  ];
}

/** Figures that no rule has spoken of. A sum said to be the fee or the price is held against just that. */
function figureClaims(sentence: string, taken: [number, number][], g: Ground, known: Known[]): Claim[] {
  return figuresIn(sentence).flatMap((f): Claim[] => {
    const raw = rawOf(sentence, f);
    const at: [number, number] = [f.at, f.at + raw.length];
    if (!raw || taken.some(([a, b]) => at[0] < b && at[1] > a)) return [];
    const claim = (rest: Pick<Claim, "state" | "why" | "proof">): Claim[] => [{ at, words: raw, ...rest }];
    const before = sentence.slice(0, f.at);
    const year = isYear(f, raw);
    if (year && g.home.builtYear === f.value) return claim({ state: "supported", proof: fact("builtYear", f.value) });
    if (year && /(?:(?:bygg|uppför)\p{L}*\s+(?:\p{L}+\s+){0,2}|\bhus(?:et)? från )$/iu.test(before) && g.home.builtYear) return claim(g.home.builtYear === f.value ? { state: "supported", proof: fact("builtYear", f.value) } : { state: "against", why: "wrong", proof: fact("builtYear", g.home.builtYear) });
    if (f.unit === "money") {
      const named = /avgift\p{L}*\s+(?:\p{L}+\s+){0,4}$/iu.test(before) ? "monthlyFee" : /pris\p{L}*\s+(?:\p{L}+\s+){0,3}$/iu.test(before) ? "price" : undefined;
      const value = named && factOf(g.home, named);
      if (named && typeof value === "number") return claim(isKnown(f, [{ value, step: 1, at: 0, unit: "money" }]) ? { state: "supported", proof: fact(named, value) } : { state: "against", why: "wrong", proof: fact(named, value) });
    }
    const counts = year ? "year" : countsOf(sentence, f, raw);
    const hit = known.find((k) => k.counts === counts && isKnown(f, [k.figure]));
    return claim(hit ? { state: "supported", proof: hit.proof } : { state: "open", why: "figure" });
  });
}
/** Places in the text that are no claims: the address, the number of a bus, and the month and day of a date. */
function namesIn(sentence: string, g: Ground): [number, number][] {
  const street = g.home.address.replace(/[^\p{L}\p{N} ]/gu, ".");
  const brf = g.home.association?.name?.replace(/[^\p{L}\p{N} ]/gu, ".");
  const number = /\d+\s?\p{L}?$/u.exec(g.home.address)?.[0];
  return [
    ...[...sentence.matchAll(new RegExp(street, "giu")), ...(brf ? sentence.matchAll(new RegExp(brf, "giu")) : []), ...sentence.matchAll(/(?<=\b(?:19|20)\d\d)-\d\d(?:-\d\d)?\b/g), ...sentence.matchAll(/\bhttps?:\S+/g), ...sentence.matchAll(/(?<=\b(?:buss|linje|väg|e) ?)\d+\b/gi), ...(number ? sentence.matchAll(new RegExp(`(?<=(?:gatan|vägen|backen|gränd|stigen|torget)\\s)${number}`, "giu")) : [])].map((m): [number, number] => [m.index, m.index + m[0].length]),
  ];
}

/** Reads a sales text and holds every claim in it against what is known about the home. */
export function checkText(text: string, g: Ground, vouched: Record<string, Vouch> = {}): Checked[] {
  const known = knownFigures(g);
  return sentencesOf(text).map(({ sentence, at }) => {
    const claims: Claim[] = [];
    const taken = namesIn(sentence, g);
    for (const { finds, say } of RULES) {
      finds.lastIndex = 0;
      for (let m = finds.exec(sentence); m; m = finds.exec(sentence)) {
        const place: [number, number] = [m.index, m.index + m[0].length];
        if (!m[0].trim() || taken.some(([a, b]) => place[0] < b && place[1] > a)) continue;
        const verdict = say(m, sentence, g);
        if (!verdict) continue;
        taken.push(place);
        claims.push({ at: place, words: m[0].trim(), ...verdict });
      }
    }
    // The year of a plan is part of the plan.
    if (claims.some((c) => c.why === "plan" || c.why === "passed")) for (const y of sentence.matchAll(/\b20\d\d\b/g)) taken.push([y.index, y.index + 4]);
    claims.push(...figureClaims(sentence, taken, g, known));
    claims.sort((a, b) => a.at[0] - b.at[0]);
    const vouch = vouched[sentence];
    const worst = claims.some((c) => c.state === "against") ? "against" : claims.some((c) => c.state === "open") ? "open" : claims.length ? "supported" : "plain";
    return { sentence, at, claims: claims.map((c) => ({ ...c, at: [c.at[0] + at[0], c.at[1] + at[0]] as [number, number] })), state: worst === "open" && vouch ? "settled" : worst, ...(vouch ? { vouch } : {}) };
  });
}

/** What still needs a source or a correction, in all the sales texts of a home. */
export function unsupported(g: Ground, vouched?: Record<string, Vouch>): { key: FactKey; checked: Checked[] }[] {
  return SALES.flatMap((key) => {
    const value = factOf(g.home, key);
    const text = Array.isArray(value) ? value.join("\n") : typeof value === "string" ? value : "";
    const checked = checkText(text, g, vouched).filter((c) => c.state === "open" || c.state === "against");
    return checked.length ? [{ key, checked }] : [];
  });
}

/** Whether the English says the same figures as the Swedish. It is read by those who cannot see that it does not. */
export function figuresApart(swedish: string, english: string): number[] {
  const values = (t: string) => figuresIn(t.replace(/\b\d+:an?\b/g, "")).filter((f) => f.value > 10);
  const [sv, en] = [values(swedish), values(english)];
  return [...new Set(en.filter((f) => !isKnown(f, sv)).map((f) => f.value))];
}
