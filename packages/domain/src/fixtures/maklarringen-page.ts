/** Made-up page in the source's format, for tests only. Keep every value obviously fictional. */
export function samplePage(over: Record<string, unknown> = {}): Record<string, unknown> {
  const sv = (value: string) => [{ language: "sv", value }, { language: "en", value: "English" }];
  return {
    VitecId: "OBJ_TEST_1",
    slug: { current: "testgatan-1a-al-objtest1" },
    StreetAddress: "TESTGATAN 1A",
    AreaName: "PROVBY CENTRUM",
    City: "PROVSTAD",
    Municipality: "Provstad",
    Status: "3",
    BiddingActive: true,
    internetSettings: { bidSetting: "ShowBidding" },
    Latitude: 59.5,
    Longitude: 18.1,
    Price: 1_000_000,
    MonthlyFee: 4_000,
    SumOperationCost: 6_000,
    LivingSpace: 50,
    Rooms: 2,
    SaleHeadline: sv("Testrubrik"),
    LongSaleDescription: sv(
      "+ Första punkten \r\n+ Andra punkten som \r\nfortsätter\r\n\r\nFörsta stycket.\r\n\r\nAndra stycket.\r\n\r\nVid intresse kontakta ansvarig mäklare, Test Testsson",
    ),
    AccordionsData: {
      SmallOverview: [],
      LargeOverview: [
        { type: "monthlyFeeDesc", text: "Värme ingår." },
        { type: "yearBuilt", text: "1958" },
        { type: "numBedrooms", text: "1 - 1" },
        { type: "elevator", text: "Nej" },
        { type: "balcony", text: "Ja" },
        { type: "floor", text: 2, extraText: "av 3" },
        { type: "energyClass", text: "D" },
        { type: "energyDeclaration", text: "Utförd 2025-04-04" },
        { type: "primaryEnergyNo", text: "76" },
        { type: "propertyElectricity", text: 6000 },
        { type: "kitchenType", text: null },
      ],
      AssociationInfo: {
        AssociationFacts: [
          { title: "Föreningsnamn", text: "Brf Testet (Provförvaltning)" },
          { title: "Epost", text: "styrelsen@example.org" },
          { title: "Antal lägenheter", text: 12 },
          { title: "Äkta/oäkta bostadsrättsförening", text: "Oäkta" },
        ],
        AssociationLongTexts: [{ title: "Renoveringar", text: "Tak 2012.\r\nStammar 2008." }, { title: "Parkering" }],
      },
      GeneralArea: [
        { title: "Namn", text: "PROVBY" },
        { title: "Kommunikation", text: sv("Buss.") },
      ],
      Documents: [{ id: "D1", Name: "Årsredovisning_2024.pdf", Url: "https://example.org/docs/Års redovisning.pdf?sig=a" }],
    },
    Images: [
      { _key: "M2", Url: "https://example.org/2", OrderNumber: 2, ShowImageOnInternet: true, Category: "Planritningar" },
      { _key: "M1", Url: "https://example.org/1", OrderNumber: 1, ShowImageOnInternet: true, Text: null },
      { _key: "M3", Url: "https://example.org/3", OrderNumber: 3, ShowImageOnInternet: false },
    ],
    Viewings: [
      { id: "V1", startTime: "2026-08-13T18:00:00.000Z", endTime: "2026-08-13T18:30:00.000Z", bookableFromInternet: true, showOnInternet: true },
      { id: "V2", startTime: "2027-01-10T13:00:00.000Z", endTime: "2027-01-10T14:00:00.000Z", showOnInternet: true },
      { id: "V3", startTime: "2026-11-01T00:00:00.000Z", endTime: "2026-11-01T00:00:00.000Z", commentary: "Kontakta mäklare", showOnInternet: true },
      { id: "V4", startTime: "2026-11-01T10:00:00.000Z", endTime: "2026-11-01T11:00:00.000Z", showOnInternet: false },
    ],
    ...over,
  };
}

export const asHtml = (page: Record<string, unknown>) =>
  `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { pageData: page } } })}</script></html>`;
