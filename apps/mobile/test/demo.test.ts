import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { Home, Portal } from "@ljuset/domain";

vi.mock("../src/phone/files", () => ({ at: (uri: string) => uri }));
const picture = (id: string) => ({ id, path: id, widths: [960], width: 3, height: 2, blur: "", alt: "" });
const home = (n: number) => ({ id: `H${n}`, slug: `provgatan-${n}`, address: `Provgatan ${n}`, status: "for-sale", hero: picture(`p${n}`), walk: [], surroundings: [], documents: [], viewings: [], highlights: [], description: ["Prov."], areaTexts: [], mandatoryExtras: [] }) as unknown as Home;
beforeAll(() => {
  const portal: Portal = { homes: [home(1), home(2), home(3)] };
  globalThis.PORTAL = { sv: portal, en: portal };
});
afterAll(() => void (globalThis.PORTAL = undefined));

it("the made-up client has something of everything there is to see", async () => {
  const { demoGateway: g } = await import("../src/gateway/demo");
  const { DEMO_CODES } = await import("../src/gateway/demo-codes");
  expect((await g.portal("sv", false)).homes).toHaveLength(3);
  const opened = await g.useKey(DEMO_CODES.key);
  expect(opened).toMatchObject({ status: "open" });
  g.as((opened as { word: string }).word);
  const me = await g.me();
  expect(me.people.map((p) => p.name)).toEqual(["Kim Exempel"]);
  for (const kind of ["rooms", "visits", "steps", "pictureRequests", "textRequests", "updates", "questions", "intakes", "sales"] as const) expect(me[kind].length, kind).toBeGreaterThan(0);
});
