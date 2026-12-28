import { describe, expect, it } from "vitest";
import { translatePortal, untranslated, type Portal } from "../src/index";

const portal = {
  homes: [{ id: "1", slug: "kok-1", address: "Köksgatan 1", headline: "Ett ljust kök", walk: [{ label: "Kök", pictures: [{ alt: "Ett ljust kök", path: "Kök" }] }], price: 3 }],
} as unknown as Portal;

describe("translatePortal", () => {
  const words = { "Ett ljust kök": "A bright kitchen", Kök: "Kitchen", "Köksgatan 1": "Kitchen Street 1" };
  it("swaps texts wherever they stand, and leaves names, addresses and files alone", () => {
    const [home] = translatePortal(portal, words).homes;
    expect(home).toMatchObject({ slug: "kok-1", address: "Köksgatan 1", headline: "A bright kitchen", price: 3, walk: [{ label: "Kitchen", pictures: [{ alt: "A bright kitchen", path: "Kök" }] }] });
  });
  it("shows the Swedish text when the source has changed it since it was translated", () => {
    const changed = { homes: [{ ...portal.homes[0], headline: "Ett ännu ljusare kök" }] } as Portal;
    expect(translatePortal(changed, words).homes[0]!.headline).toBe("Ett ännu ljusare kök");
    expect(untranslated(changed, words)).toEqual(["Ett ännu ljusare kök"]);
  });
});
