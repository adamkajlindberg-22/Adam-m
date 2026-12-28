import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { stepAt, totp } from "../../../packages/server/src/secrets";
import { KEY, Stage } from "./stage";

/** The promises of stage 2, from the source all the way to what a visitor sees. Made-up homes only. */
test.describe.configure({ mode: "serial" });
test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to run the whole chain.");

const stage = new Stage();
test.beforeAll(async ({}, info) => {
  info.setTimeout(60_000);
  await stage.open(3210 + Number(process.env.PORT_OFFSET ?? 0) + info.parallelIndex);
  stage.agency.put("OBJ1", { StreetAddress: "ALVÄGEN 1", slug: { current: "alvagen-1-al-obj1" } });
  stage.agency.put("OBJ2", { StreetAddress: "BJÖRKVÄGEN 2", slug: { current: "bjorkvagen-2-al-obj2" } });
  expect((await stage.read()).status).toBe("ok");
});
test.afterAll(() => stage.close());

const visit = async (page: Page, path: string) => {
  const res = await page.goto(stage.base + path);
  return res!.status();
};
async function studio(page: Page, view = "start") {
  await stage.asAdam(page.context());
  await page.goto(`${stage.base}/studio#${view}`);
  await expect(page.locator("main h1")).toBeVisible();
}
const section = async (page: Page, name: string) => {
  const box = page.locator("details", { has: page.getByRole("heading", { name, exact: true }) });
  if (!(await box.evaluate((d: HTMLDetailsElement) => d.open))) await box.locator("summary").click();
  return box;
};
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Sparat" })).toBeVisible();
};

test("the Studio opens only with two things", async ({ page }) => {
  await page.goto(`${stage.base}/studio`);
  expect((await page.request.get(`${stage.base}/api/studio`)).status()).toBe(401);
  await page.getByLabel("Nyckel").fill("fel nyckel");
  await page.getByRole("button", { name: "Öppna Studion" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Nyckeln stämmer inte" })).toBeVisible();
  await page.getByLabel("Nyckel").fill(KEY);
  await page.getByRole("button", { name: "Öppna Studion" }).click();
  await expect(page.locator("main h1")).toHaveText("Ett lås till");
  expect((await page.request.get(`${stage.base}/api/studio`)).status(), "the first key alone opens nothing").toBe(401);
  await page.getByRole("button", { name: "Använd en kod från en app" }).click();
  stage.phone = (await page.locator("code").innerText()).replace(/\s/g, "");
  const code = page.getByLabel("Sexsiffrig kod från appen");
  await code.fill("000000");
  await page.getByRole("button", { name: "Lås upp" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Koden stämmer inte" })).toBeVisible();
  await code.fill(totp(stage.phone, stepAt(Date.now())));
  await page.getByRole("button", { name: "Lås upp" }).click();
  await expect(page.locator("main h1")).toHaveText("Inget väntar på dig");
  await stage.keep(page.context());
});

test("the page stands still while the rest of the Studio is fetched", async ({ page }) => {
  await studio(page, "regler");
  const last = page.getByRole("button", { name: /^Spara/ }).last();
  await last.scrollIntoViewIfNeeded();
  const field = page.locator("main input:not([type=checkbox])").last();
  await field.focus();
  const at = await page.evaluate(() => scrollY);
  expect(at, "there is something to scroll").toBeGreaterThan(0);
  // The rest is asked for a little more than a second after the first view has come.
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => scrollY)).toBe(at);
  await expect(field).toBeFocused();
});

test("a part that cannot be fetched says so, and comes when the connection is back", async ({ page }) => {
  const scripts = "**/_next/static/chunks/*.js";
  await studio(page);
  await page.route(scripts, (r) => r.abort());
  await page.getByRole("navigation", { name: "Studion" }).getByRole("link", { name: "Kunder" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Studion kunde inte hämtas");
  await page.unroute(scripts);
  await page.getByRole("button", { name: "Försök igen" }).click();
  await expect(page.locator("main h1")).toHaveText("Kunder");
});

test("an address that names a part of a home opens at that part", async ({ page }) => {
  await studio(page, "hem-OBJ1.pictures");
  const pictures = page.locator("#pictures");
  await expect(pictures).toHaveAttribute("open", "");
  await expect.poll(() => pictures.evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeLessThan(200);
  await expect(pictures.locator("summary")).toBeFocused();
});

test("Adam's own words are shown in both languages", async ({ page }) => {
  await studio(page, "hem-OBJ1");
  await expect(page.locator("h1")).toHaveText("Alvägen 1");
  const words = await section(page, "Texter");
  await words.getByLabel("Rubrik", { exact: true }).fill("Adams egen rubrik");
  await words.getByLabel("På engelska: Rubrik").fill("Adam's own headline");
  await save(page);
  expect(await visit(page, "/bostader/alvagen-1")).toBe(200);
  await expect(page.locator("main")).toContainText("Adams egen rubrik");
  await visit(page, "/en/bostader/alvagen-1");
  await expect(page.locator("main")).toContainText("Adam's own headline");
});

test("a change at the source is shown, and leaves Adam's words alone", async ({ page }) => {
  stage.agency.put("OBJ1", { StreetAddress: "ALVÄGEN 1", slug: { current: "alvagen-1-al-obj1" }, Price: 1_250_000, SaleHeadline: [{ language: "sv", value: "Ny rubrik från källan" }] });
  await studio(page);
  await page.getByRole("button", { name: "Hämta nu" }).click();
  await expect(page.locator("h1")).toHaveText("En sak väntar på dig");
  await expect(page.getByRole("heading", { name: "Rubrik har ändrats hos Mäklarringen" })).toBeVisible();
  await visit(page, "/bostader/alvagen-1");
  await expect(page.locator("main")).toContainText("1\u00a0250\u00a0000");
  await expect(page.locator("main")).toContainText("Adams egen rubrik");
  await expect(page.locator("main")).not.toContainText("Ny rubrik från källan");
  await studio(page);
  await page.getByRole("button", { name: "Behåll min" }).click();
  await expect(page.locator("h1")).toHaveText("Inget väntar på dig");
});

test("the portal stands on its own when the source is down", async ({ page }) => {
  stage.agency.down = true;
  await studio(page);
  await page.getByRole("button", { name: "Hämta nu" }).click();
  await expect(page.locator("main")).toContainText("Den senaste hämtningen misslyckades");
  expect(await visit(page, "/bostader")).toBe(200);
  await expect(page.locator("article")).toHaveCount(2);
  expect(await visit(page, "/bostader/alvagen-1")).toBe(200);
  await expect.poll(() => page.locator("main img").first().evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await stage.asAdam(page.context());
  await visit(page, "/bostader/alvagen-1");
  const paper = await page.getByRole("link", { name: "Årsredovisning 2024", exact: true }).getAttribute("href");
  expect((await page.request.get(stage.base + paper!)).headers()["content-type"]).toBe("application/pdf");
  expect(await page.content()).not.toContain(stage.agency.origin + "/picture");
  stage.agency.down = false;
});

test("a home that disappears is hidden and kept until Adam decides", async ({ page }) => {
  const gone = stage.agency.homes.get("OBJ2")!;
  stage.agency.homes.delete("OBJ2");
  expect((await stage.read()).status).toBe("ok");
  expect(await visit(page, "/bostader/bjorkvagen-2")).toBe(404);
  await studio(page);
  await expect(page.getByRole("heading", { name: "Bostaden ligger inte längre på din profil" })).toBeVisible();
  await page.getByRole("button", { name: "Visa som såld" }).click();
  await expect(page.locator("h1")).toHaveText("Inget väntar på dig");
  expect(await visit(page, "/bostader/bjorkvagen-2")).toBe(200);
  await expect(page.locator("main")).toContainText("Såld");
  stage.agency.homes.set("OBJ2", gone);
  await stage.read();
});

test("Adam adds a home of his own, and it waits for the seller's yes", async ({ page }) => {
  await studio(page, "ny");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Skriv adressen.")).toBeVisible();
  await expect(page.getByLabel("Adress")).toBeFocused();
  await page.getByLabel("Adress").fill("Egen väg 3");
  await page.getByLabel("Pris", { exact: true }).fill("mycket");
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Skriv beloppet med siffror")).toBeVisible();
  await page.getByLabel("Pris", { exact: true }).fill("4 200 000");
  const pictures = await section(page, "Bilder");
  const photo = await sharp({ create: { width: 1500, height: 1000, channels: 3, background: "#2F4A5C" } }).jpeg().toBuffer();
  await pictures.getByLabel("Lägg till bilder").setInputFiles([{ name: "kök.jpg", mimeType: "image/jpeg", buffer: photo }]);
  await pictures.getByRole("button", { name: /^Ändra:/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Rum", { exact: true }).selectOption({ label: "Nytt rum" });
  await dialog.getByLabel("Rummets namn").fill("Kök");
  await dialog.getByLabel("Beskriv bilden").fill("Kök med blå väggar");
  await dialog.getByLabel("Bilden är digitalt ändrad").check();
  await dialog.getByRole("button", { name: "Klar" }).click();
  await expect(dialog.getByText("Skriv vad som är ändrat")).toBeVisible();
  await dialog.getByLabel("Vad är ändrat?").fill("Väggarna är målade i datorn");
  await dialog.getByLabel("Lägg till originalbilden").setInputFiles([{ name: "original.jpg", mimeType: "image/jpeg", buffer: photo }]);
  await expect(dialog.getByRole("img", { name: "Originalet" })).toBeVisible();
  await dialog.getByRole("button", { name: "Klar" }).click();
  await save(page);
  await expect(page.locator("h1")).toHaveText("Egen väg 3");
  expect(await visit(page, "/bostader/egen-vag-3")).toBe(404);

  await studio(page, "bostader");
  await page.getByRole("link", { name: /Egen väg 3/ }).click();
  await page.getByRole("link", { name: "Förhandsgranska" }).click();
  await expect(page.locator("h1")).toHaveText("Egen väg 3");
  await expect(page.locator("main")).toContainText("Väggarna är målade i datorn");
  await page.getByRole("link", { name: "Tillbaka till Studion" }).click();

  await page.getByLabel("Visas för alla").check();
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByText("Fyll i när säljaren godkände")).toBeVisible();
  await page.getByLabel(/Säljaren har godkänt/).fill("2026-12-01");
  await save(page);
  expect(await visit(page, "/bostader/egen-vag-3")).toBe(200);
  await expect(page.locator("main")).toContainText("4\u00a0200\u00a0000");
  await expect(page.locator("main")).toContainText("Väggarna är målade i datorn");
  await expect(page.locator("main a[href*='maklarringen.se/']")).toHaveCount(0);
  await page.getByRole("button", { name: /Kök med blå väggar/ }).click();
  await page.getByRole("button", { name: "Jämför med originalet" }).click();
  const slider = page.getByRole("dialog").getByRole("slider");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("51");
  await visit(page, "/bostader");
  await expect(page.locator("article", { hasText: "Egen väg 3" })).toContainText("Digitalt ändrad bild: Väggarna är målade i datorn");
});

test("homes are read from a file as drafts", async ({ page }) => {
  await studio(page, "fil");
  await page.getByLabel("Klistra in rader").fill("Adress\tPris\tRum\tByggår\nFilgatan 7\t3 100 000\t2,5\tgammalt\n\t1\t1\t1950");
  await expect(page.getByRole("heading", { name: "1 bostad i filen" })).toBeVisible();
  await expect(page.locator("main")).toContainText('Byggår: "gammalt" går inte att läsa');
  await expect(page.locator("main")).toContainText("Adress saknas");
  await page.getByRole("button", { name: "Lägg till 1 utkast" }).click();
  await expect(page.locator("main")).toContainText("1 bostad är inläst som utkast.");
  await page.getByRole("link", { name: "Bostäder", exact: true }).click();
  await expect(page.getByRole("link", { name: /Filgatan 7/ })).toContainText("Utkast");
  expect(await visit(page, "/bostader/filgatan-7")).toBe(404);
});

test("a client's words are shown only with a date for the agreement", async ({ page }) => {
  await studio(page, "profil");
  await page.getByLabel("Titel").fill("Din mäklare i Täby");
  await page.getByRole("button", { name: "Lägg till en kundröst" }).click();
  await page.getByLabel("Kundens ord").fill("Påhittat omdöme för testet.");
  await page.getByLabel(/Namn, så som kunden/).fill("Test Kund");
  await save(page);
  await visit(page, "/adam");
  await expect(page.locator("main")).toContainText("Din mäklare i Täby");
  await expect(page.locator("main")).not.toContainText("Påhittat omdöme");
  await studio(page, "profil");
  await page.getByLabel("Kunden godkände den").fill("2026-12-10");
  await save(page);
  await visit(page, "/adam");
  await expect(page.locator("blockquote")).toContainText("Påhittat omdöme för testet.");
  await expect(page.locator("main")).toContainText("Test Kund");
});

for (const view of ["start", "bostader", "hem-OBJ1", "ny", "fil", "profil", "hamtningar"])
  test(`the Studio's ${view} is whole and accessible`, async ({ page }) => {
    const look = ["start", "ny", "profil"].includes(view) ? "dark" : "light";
    await page.addInitScript((l) => localStorage.setItem("ljuset.appearance.v1", l), look);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await studio(page, view);
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await page.waitForLoadState("networkidle");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
