/** Three homes that do not exist, with pictures drawn here. No real listing is in the tests. */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";

const sharp = createRequire(join(import.meta.dirname, "../../../packages/server/package.json"))("sharp");
const COLOURS = ["#8fa3a8", "#b9a48c", "#6f7f6a", "#a88f97", "#7d8794", "#c0b49a"];
let made = 0;
const drawn = [];
const picture = (alt, tall = false) => {
  const n = ++made;
  const [width, height] = tall ? [800, 1200] : [1200, 800];
  drawn.push([`p${n}`, width, height, COLOURS[n % COLOURS.length]]);
  return { id: `bild-${n}`, path: `p${n}`, widths: [width], width, height, blur: "", alt };
};
const home = (n, more) => {
  const hero = picture(`Vardagsrum på Provgatan ${n}`);
  const altered = picture("Sovrum med möbler");
  return {
    id: `prov-${n}`,
    slug: `provgatan-${n}`,
    status: "for-sale",
    address: `Provgatan ${n}`,
    area: "Provstaden",
    city: "Täby",
    municipality: "Täby",
    position: { lat: 59.44 + n / 1000, lng: 18.07 },
    tenure: "Bostadsrätt",
    price: 2_000_000 + n * 500_000,
    monthlyFee: 3_000 + n * 500,
    operatingCost: 4_800,
    livingArea: 40 + n * 12.5,
    roomCount: n + 1,
    floor: n,
    floors: 4,
    builtYear: 1990 + n,
    energyClass: "C",
    elevator: n % 2 === 0,
    headline: `En påhittad bostad med nummer ${n}`,
    highlights: ["Balkong mot väster", "Förråd i källaren"],
    description: ["Den här bostaden finns inte. Den är till för att prova appen.", "Köket har fönster mot gården."],
    areaTexts: [{ kind: "service", text: "En affär i hörnet." }],
    mandatoryExtras: [],
    documents: [],
    viewings: [],
    hero,
    walk: [
      { id: "vardagsrum", label: "Vardagsrum", pictures: [hero, picture("Vardagsrummet från dörren")] },
      { id: "sovrum", label: "Sovrum", pictures: [{ ...altered, altered: { what: "Möblerna är tillagda i bilden", ai: true, original: { ...picture("Tomt sovrum"), id: `${altered.id}-original` } } }, picture("Sovrummets fönster", true)] },
    ],
    surroundings: [picture("Gatan utanför")],
    plan: picture(`Planritning av Provgatan ${n}`),
    association: { name: "Brf Provet", apartments: 24, ownsLand: true },
    ...more,
  };
};
export async function makePortal(folder) {
  const portal = {
    homes: [home(1, {}), home(2, { status: "coming", price: undefined }), home(3, {})],
    agent: { name: "Adam Lindberg", title: "Registrerad fastighetsmäklare", office: "Mäklarringen Täby", phone: "070-000 00 00", email: "adam@example.com", areas: [], quotes: [], portrait: picture("Adam Lindberg", true) },
    syncedAt: "2026-12-28T08:00:00.000Z",
  };
  await mkdir(join(folder, "media"), { recursive: true });
  await Promise.all(
    drawn.map(([name, width, height, colour]) =>
      sharp({ create: { width, height, channels: 3, background: colour } })
        .webp({ quality: 40 })
        .toFile(join(folder, "media", `${name}-${width}.webp`)),
    ),
  );
  await writeFile(join(folder, "portal.js"), `globalThis.PORTAL=${JSON.stringify({ sv: portal, en: portal })}`);
}
