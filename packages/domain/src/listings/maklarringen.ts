import { zonedTime } from "../light/sun";
import type { Agent } from "./source";
import { cleanText, sentenceCase, splitSalesText } from "./text";
import type { Association, DocumentKind, Listing, ListingStatus } from "./types";

/**
 * Reads the structured data Mäklarringen's own pages carry. Pure functions: no network, no disk.
 * Vitec Connect replaces this file once access is granted; nothing outside `listings/` depends on it.
 */
type Json = Record<string, unknown>;
interface Row {
  title?: string;
  type?: string;
  text?: unknown;
  extraText?: string;
}

export class SourceFormatError extends Error {
  override name = "SourceFormatError";
}

export function readPageData(html: string): Json {
  const match = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!match) throw new SourceFormatError("The page carries no structured data");
  const page = (JSON.parse(match[1]!) as { props?: { pageProps?: { pageData?: Json } } }).props?.pageProps?.pageData;
  if (!page) throw new SourceFormatError("The structured data has no page");
  return page;
}

const str = (v: unknown): string | undefined => {
  const value = Array.isArray(v)
    ? (v as Json[]).find((x) => x?.language === "sv")?.value
    : typeof v === "number"
      ? String(v)
      : v;
  if (typeof value !== "string") return undefined;
  return cleanText(value) || undefined;
};
/** Zero means "not filled in" at the source, for prices and costs alike. */
const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v.replace(/\s/g, "").replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) && n !== 0 ? n : undefined;
};
const yes = (v: unknown): boolean | undefined =>
  typeof v === "boolean" ? v : /^ja\b/i.test(str(v) ?? "") ? true : /^nej\b/i.test(str(v) ?? "") ? false : undefined;

export function toStatus(code: string | undefined, bidding: boolean): ListingStatus {
  switch (code) {
    case "2":
    case "11":
    case "17":
      return "coming";
    case "3":
    case "14":
      return bidding ? "bidding" : "for-sale";
    case "8":
    case "13":
      return "reserved";
    case "4":
    case "10":
      return "sold";
    default:
      return "withdrawn";
  }
}

/**
 * The source writes Swedish wall clock time but marks it as UTC: a viewing at 13:00 in Stockholm
 * is stored as 13:00Z and shown as 13:00 on their page. Reading it as UTC would move every viewing.
 */
export function wallClockToInstant(value: unknown): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(typeof value === "string" ? value : "");
  if (!m) return undefined;
  const [, y, mo, d, h, mi] = m.map(Number) as [number, number, number, number, number, number];
  return zonedTime(y, mo, d, h * 60 + mi).toISOString();
}

function documentKind(name: string): DocumentKind {
  const n = name.toLocaleLowerCase("sv");
  if (n.includes("årsredovisning")) return "annual-report";
  if (n.includes("stadgar")) return "statutes";
  if (/ekonomisk[ _]plan/.test(n)) return "economic-plan";
  if (n.includes("energideklaration")) return "energy";
  if (n.includes("besiktning")) return "inspection";
  if (n.includes("objektsbeskrivning")) return "description";
  return "other";
}

function readAssociation(info: { AssociationFacts?: Row[]; AssociationLongTexts?: Row[] } | undefined): Association | undefined {
  if (!info) return undefined;
  const facts = new Map((info.AssociationFacts ?? []).map((r) => [r.title, r.text]));
  const texts = new Map((info.AssociationLongTexts ?? []).map((r) => [r.title, str(r.text)]));
  const tax = str(facts.get("Äkta/oäkta bostadsrättsförening"))?.toLocaleLowerCase("sv");
  const a: Association = {
    // Some names carry the accountant in brackets. Board members' private addresses are never imported.
    name: str(facts.get("Föreningsnamn"))?.replace(/\s*\([^)]*\)\s*$/, ""),
    orgNumber: str(facts.get("Organisationsnummer")),
    website: str(facts.get("Hemsida")),
    ownsLand: str(facts.get("Äger föreningen marken"))?.replace(/\.$/, ""),
    homes: num(facts.get("Antal lägenheter")),
    rentals: num(facts.get("Antal hyreslägenheter")),
    premises: num(facts.get("Antal lokaler")),
    transferFee: num(facts.get("Överlåtelseavgift")),
    pledgeFee: num(facts.get("Pantsättningsavgift")),
    acceptsLegalEntity: str(facts.get("Tillåter föreningen juridisk person som köpare")),
    acceptsSharedOwnership: str(facts.get("Tillåter föreningen delat ägande")),
    taxStatus: tax === "äkta" ? "genuine" : tax === "oäkta" ? "non-genuine" : undefined,
    about: texts.get("Allmänt om föreningen"),
    renovations: texts.get("Renoveringar"),
    parking: texts.get("Parkering"),
    insurance: texts.get("Försäkring"),
    sharedSpaces: texts.get("Gemensamma utrymmen"),
    feeInformation: texts.get("Information om månadsavgift"),
    broadband: texts.get("Tv & Bredband"),
    other: texts.get("Övrigt"),
  };
  return prune(a);
}

/** Drops undefined keys so a missing fact is missing, also in stored JSON. */
function prune<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

const AREA_KINDS: Record<string, Listing["areaTexts"][number]["kind"]> = {
  "Allmänt om området": "about",
  Närservice: "service",
  Kommunikation: "transport",
  "Övrigt om området": "other",
  Parkering: "parking",
};

export function parseListing(page: Json, sourceUrl: string): Listing {
  const id = str(page.VitecId);
  const address = str(page.StreetAddress);
  if (!id || !address) throw new SourceFormatError(`Listing without id or address: ${sourceUrl}`);
  if (page.HideAddress === true) throw new SourceFormatError(`${id}: the address is hidden at the source and needs a manual decision`);

  const acc = (page.AccordionsData ?? {}) as Record<string, unknown>;
  const rows = [...((acc.SmallOverview as Row[]) ?? []), ...((acc.LargeOverview as Row[]) ?? [])];
  const byType = new Map(rows.filter((r) => r.type && r.text != null && r.text !== "").map((r) => [r.type!, r]));
  const t = (type: string) => str(byType.get(type)?.text);
  const n = (type: string) => num(byType.get(type)?.text);

  const { highlights, description } = splitSalesText(str(page.LongSaleDescription) ?? "");
  const energy = n("primaryEnergyNo");
  const floors = /av\s+(\d+)/.exec(byType.get("floor")?.extraText ?? "")?.[1];
  const costParts = [
    ["El", n("propertyElectricity")],
    ["Uppvärmning", n("heatingCost")],
    ["Vatten och avlopp", n("waterAndSewageCost")],
    ["Försäkring", n("insuranceCost")],
  ].flatMap(([label, amount]) => (typeof amount === "number" ? [{ label: label as string, amount }] : []));

  const images = ((page.Images as Json[]) ?? []).filter((i) => i.ShowImageOnInternet !== false);
  const slug = str((page.slug as Json | undefined)?.current) ?? sourceUrl.split("/").pop()!;

  return prune<Listing>({
    id,
    slug: slug.replace(/-[a-z]{2}-obj.*$/, ""),
    sourceUrl,
    status: toStatus(str(page.Status), page.BiddingActive === true && (page.internetSettings as Json)?.bidSetting === "ShowBidding"),
    address: sentenceCase(address),
    area: str(page.AreaName) && sentenceCase(str(page.AreaName)!),
    city: str(page.City) && sentenceCase(str(page.City)!),
    municipality: str(page.Municipality),
    position: num(page.Latitude) && num(page.Longitude) ? { lat: num(page.Latitude)!, lng: num(page.Longitude)! } : undefined,

    price: num(page.Price),
    monthlyFee: num(page.MonthlyFee),
    feeIncludes: t("monthlyFeeDesc"),
    operatingCost: num(page.SumOperationCost),
    operatingCostParts: costParts.length ? costParts : undefined,
    operatingCostNote: t("operationDesc"),
    household: n("personsInTheHousehold"),

    livingArea: num(page.LivingSpace),
    areaSource: t("areaSource"),
    rooms: num(page.Rooms),
    bedrooms: t("numBedrooms")?.replace(/^(\d+) - \1$/, "$1"),
    floor: n("floor"),
    floors: num(floors),
    elevator: yes(byType.get("elevator")?.text),
    balcony: yes(byType.get("balcony")?.text),
    patio: yes(byType.get("patio")?.text),
    outdoorNote: t("patioDesc"),
    parkingNote: t("parkingLotDesc"),

    tenure: t("disposalForm"),
    buildingType: t("buildingType"),
    builtYear: n("yearBuilt"),
    heating: t("heating"),
    ventilation: t("ventilationType"),
    windows: t("windows"),
    broadband: t("utilities"),
    otherBuildings: t("otherBuildings"),
    renovations: t("renovations"),
    energyClass: t("energyClass"),
    energyUse: energy ?? n("energyConsumption"),
    energyUseKind: energy ? "primary" : n("energyConsumption") ? "consumption" : undefined,
    energyDeclaredAt: /\d{4}-\d{2}-\d{2}/.exec(t("energyDeclaration") ?? "")?.[0],

    shareInAssociation: n("shareInAssociation"),
    netDebt: n("associationNetDebt"),
    netDebtNote: t("associationNetDebtDesc"),
    apartmentNumber: t("registerApartmentNo"),
    association: readAssociation(acc.AssociationInfo as never),

    headline: str(page.SaleHeadline),
    highlights,
    description,
    areaTexts: ((acc.GeneralArea as Row[]) ?? []).flatMap((r) => {
      const kind = AREA_KINDS[r.title ?? ""];
      const text = str(r.text);
      return kind && text ? [{ kind, text }] : [];
    }),

    media: images
      .map((i) =>
        prune({
          id: str(i._key)!,
          sourceUrl: str(i.Url)!,
          order: num(i.OrderNumber) ?? 0,
          kind: str(i.Category) === "Planritningar" ? ("floorplan" as const) : ("photo" as const),
          caption: str(i.Text),
        }),
      )
      .sort((a, b) => a.order - b.order),
    documents: ((acc.Documents as Json[]) ?? []).map((d) =>
      prune({
        id: str(d.id)!,
        name: str(d.Name)!.replace(/\.pdf$/i, "").replace(/_/g, " ").trim(),
        kind: documentKind(str(d.Name)!),
        url: encodeURI(str(d.Url)!),
        // Everything on the public page is public there already.
        access: "public" as const,
        changedAt: str(d.DateChangedData),
      }),
    ),
    viewings: ((page.Viewings as Json[]) ?? [])
      .filter((v) => v.showOnInternet !== false)
      .map((v) => {
        const start = wallClockToInstant(v.startTime);
        const end = wallClockToInstant(v.endTime);
        // A viewing from midnight to midnight is how the source writes "ask the agent for a time".
        const byAppointment = start !== undefined && start === end;
        return prune({
          id: str(v.id)!,
          start: byAppointment ? undefined : start,
          end: byAppointment ? undefined : end,
          note: str(v.commentary),
          bookable: v.bookableFromInternet === true,
          bookingUrl: str(v.bookingUrl),
        });
      }),
  });
}

export function parseAgent(page: Json): { agent: Agent; listingSlugs: { id: string; slug: string }[] } {
  const id = str(page._id);
  const name = str(page.BrokerName);
  if (!id || !name) throw new SourceFormatError("The profile page has no agent");
  const agent = prune<Agent>({
    id,
    name,
    title: str(page.Title)?.replace(/^Reg\.? /, "Registrerad ").replace("Fastighetsmäklare", "fastighetsmäklare"),
    phone: str(page.Cellphone),
    email: str(page.EmailAddress),
    office: str(page.OfficeName),
    about: (str(page.BrokerAbout) ?? "").split(/\n+/).map((p) => p.trim()).filter(Boolean),
    bookingUrl: str(page.BookingUrl),
    portraitUrl: str(page.MainImageVitec),
  });
  const objects = (page.Objects as Json[]) ?? [];
  const expected = num(page.ObjectsCount) ?? 0;
  // A short list must never look like listings that were taken down.
  if (objects.length !== expected) throw new SourceFormatError(`The profile names ${expected} listings but carries ${objects.length}`);
  return {
    agent,
    listingSlugs: objects.map((o) => ({ id: str(o._id)!, slug: str((o.slug as Json).current)! })),
  };
}
