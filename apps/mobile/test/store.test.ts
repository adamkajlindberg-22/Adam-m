import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", file), "utf8"));
/** The lengths that both stores accept. */
const MOST = { name: 30, subtitle: 30, short: 80, promo: 170, keywords: 100, description: 4000, new: 500 };

describe.each(["sv", "en"])("the store's texts in %s", (language) => {
  const text = read(`store/${language}.json`) as Record<keyof typeof MOST, string>;
  it("fit where they are shown", () => {
    expect(Object.keys(text).sort()).toEqual(Object.keys(MOST).sort());
    for (const [key, most] of Object.entries(MOST)) expect(text[key as keyof typeof MOST].length, key).toBeLessThanOrEqual(most);
    expect(text.keywords).not.toMatch(/, /);
  });
  it("name nothing that belongs to someone else, and promise no price", () => {
    expect(Object.values(text).join(" ")).not.toMatch(/booli|hemnet|iphone|android|gratis|bäst|best\b/i);
  });
});
describe("the phone's settings", () => {
  const { expo } = read("app.json");
  it("say in both languages why the camera and the pictures are asked for", () => {
    for (const language of ["sv", "en"]) {
      const { ios } = read(expo.locales[language]);
      for (const key of ["NSCameraUsageDescription", "NSPhotoLibraryUsageDescription"]) expect(ios[key]?.length, `${language} ${key}`).toBeGreaterThan(40);
    }
  });
  it("ask for nothing the app has no use for", () => {
    const blocked = expo.android.blockedPermissions.join(" ");
    for (const name of ["RECORD_AUDIO", "READ_CALENDAR", "READ_EXTERNAL_STORAGE"]) expect(blocked).toContain(name);
    expect(expo.android.allowBackup).toBe(false);
    expect(expo.ios.infoPlist.NSAppTransportSecurity.NSAllowsArbitraryLoads).toBe(false);
  });
});
