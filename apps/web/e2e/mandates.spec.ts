import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { KEY, Stage } from "./stage";

/** The promises of stage 6: a presentation in minutes, a seller who answers from the phone, and a book nobody else reads. Made-up people and homes only. */
test.describe.configure({ mode: "serial" });
test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to run the whole chain.");

const stage = new Stage();
const TEN_MINUTES = 10 * 60_000;
test.beforeAll(async ({}, info) => {
  info.setTimeout(60_000);
  await stage.open(3760 + Number(process.env.PORT_OFFSET ?? 0) + info.parallelIndex);
  stage.agency.put("OBJ1", { StreetAddress: "ALVÄGEN 1", City: "TÄBY", slug: { current: "alvagen-1-al-obj1" } });
  stage.agency.put("OBJ2", { StreetAddress: "BJÖRKVÄGEN 2", City: "TÄBY", slug: { current: "bjorkvagen-2-al-obj2" } });
  expect((await stage.read()).status).toBe("ok");
});
test.afterAll(() => stage.close());

const browsers = new Map<string, Page>();
async function as(browser: Browser, name: string): Promise<Page> {
  if (!browsers.has(name)) browsers.set(name, await (await browser.newContext()).newPage());
  return browsers.get(name)!;
}
async function adam(browser: Browser, view = "start") {
  const page = await as(browser, "Adam");
  await stage.asAdam(page.context());
  await page.goto("about:blank");
  await page.goto(`${stage.base}/studio#${view}`);
  await expect(page.locator("main h1")).toBeVisible();
  return page;
}
const go = (page: Page, path: string) => page.goto(stage.base + path);
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible();
const me = async (page: Page) => (await page.request.get(`${stage.base}/api/me`)).text();
const picture = (background: string) => sharp({ create: { width: 900, height: 1200, channels: 3, background } }).jpeg().toBuffer();
async function invite(browser: Browser, name: string, role: RegExp, home?: string) {
  const studio = await adam(browser, "bjud-in");
  await studio.getByLabel("Namn").fill(name);
  await studio.getByLabel("E-post").fill(`${name.split(" ")[0]!.toLowerCase()}@example.se`);
  await studio.getByRole("radio", { name: role }).check();
  if (home) await studio.getByLabel("Vilken bostad?").selectOption({ label: home });
  await studio.getByRole("button", { name: "Skapa nyckeln" }).click();
  const page = await as(browser, name.split(" ")[0]!);
  await page.goto(await studio.getByText(/\/nyckel\//).first().innerText());
  await page.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(page.locator("h1")).toContainText("rum");
  return page;
}
const kept = { karin: "", intake: "", link: "", tip: "" };

test("two buyers say what they are looking for", async ({ browser }) => {
  for (const [name, rooms] of [["Anna Exempel", 3], ["Bo Bevakare", 5]] as const) {
    const page = await invite(browser, name, /^Köpare/);
    const wish = await page.request.post(`${stage.base}/api/me`, { headers: { origin: stage.base }, data: { do: "wish", wish: { id: crypto.randomUUID(), areas: ["taby"], rooms } } });
    expect(wish.ok()).toBe(true);
  }
});

test("Adam goes from nothing to a sent presentation in under ten minutes", async ({ browser }) => {
  test.setTimeout(60_000);
  const studio = await adam(browser, "intag");
  await expect(studio.locator("main")).toContainText("Ingen presentation ännu.");
  const began = Date.now();
  await studio.getByRole("link", { name: "Ny presentation" }).first().click();
  await studio.getByRole("button", { name: "Gör presentationen" }).click();
  await expect(studio.getByText("Skriv namnet.")).toBeVisible();
  await studio.getByLabel("Namn").fill("Karin Kajuta");
  await studio.getByLabel("E-post").fill("karin@example.se");
  await studio.getByLabel("Adress").fill("Provgatan 7, Täby");
  await expect(studio.getByLabel("Område"), "the area follows the address").toHaveValue("taby");
  const map = studio.locator(".maplibregl-canvas");
  await expect(map).toBeVisible();
  await studio.waitForTimeout(600);
  await map.click({ position: { x: 120, y: 120 } });
  await expect(studio.getByRole("button", { name: "Ta bort nålen" })).toBeVisible();
  await studio.getByRole("button", { name: "Gör presentationen" }).click();
  await expect(studio.locator("h1")).toHaveText("Provgatan 7, Täby");
  kept.intake = new URL(studio.url()).hash.split("intag-")[1]!;

  await studio.getByLabel("Din hälsning").fill("Hej Karin! Kvällsljuset i ditt vardagsrum är det första jag vill visa.");
  await studio.getByLabel("Rum", { exact: true }).fill("4");
  await studio.getByLabel("Boarea, m²").fill("96");
  await studio.getByLabel("Välj från dina bostäder").selectOption({ index: 1 });
  await studio.getByRole("button", { name: /^Välj bild 1 från/ }).click();
  await studio.getByLabel("Vad vill du visa med bilden?").fill("Så här vill jag fånga morgonen.");
  await studio.getByRole("button", { name: "Spara", exact: true }).click();
  await saved(studio);
  await expect(studio.locator("main"), "Anna is content with three rooms, Bo wants five").toContainText("1 registrerad köpare söker ett hem som det här");
  await studio.locator("input[type=file]").first().setInputFiles({ name: "plan.jpg", mimeType: "image/jpeg", buffer: await picture("#ffffff") });
  await expect(studio.getByRole("button", { name: "Ta bort planritningen" })).toBeVisible();

  await studio.getByRole("button", { name: "Skapa nyckeln" }).click();
  await expect(studio.getByText("Nyckeln till Karin Kajuta är klar")).toBeVisible();
  kept.link = await studio.getByText(/\/nyckel\//).first().innerText();
  expect(Date.now() - began).toBeLessThan(TEN_MINUTES);
  const circle = await stage.circle(studio);
  kept.karin = circle.people.find((p) => p.name === "Karin Kajuta")!.id;
  expect(circle.intakes[0]!.sentAt).toBeTruthy();
  expect(JSON.stringify(circle), "the key itself is kept nowhere").not.toContain(kept.link.split("/").pop()!);
});

test("the key opens the presentation, and Adam can see that it did", async ({ browser }) => {
  const karin = await as(browser, "Karin");
  await karin.goto(kept.link);
  await karin.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(karin).toHaveURL(/\/presentation$/);
  await expect(karin.locator("h1")).toHaveText("Karin, så skulle jag visa ditt hem.");
  const main = karin.locator("main");
  await expect(main, "the town is not said twice").not.toContainText("Täby, Täby");
  for (const said of ["Kvällsljuset i ditt vardagsrum", "Så här vill jag fånga morgonen.", "1 registrerad köpare söker en bostad som din just nu.", "Närmaste grundskolor", "Vägen till såld"]) await expect(main).toContainText(said);
  await expect(karin.getByRole("img", { name: "Planritning av Provgatan 7, Täby" })).toBeAttached();
  expect(await me(karin), "never who is looking").not.toMatch(/Anna|anna@example|Bo Bevakare/);
  const studio = await adam(browser, `intag-${kept.intake}`);
  await expect(studio.locator("main")).toContainText(/Öppnad \d/);

  // Nobody else gets in, whoever they are.
  const plan = (await stage.circle(studio)).intakes[0]!.plan!.file.split("/").pop();
  const src = await karin.getByRole("img", { name: /^Planritning/ }).getAttribute("src");
  expect(src).toContain(plan);
  const file = new URL(src!, stage.base).href;
  expect((await karin.request.get(file)).status()).toBe(200);
  const anna = await as(browser, "Anna");
  expect((await anna.request.get(file)).status()).toBe(404);
  expect(await me(anna)).not.toContain("Provgatan");
  await go(anna, "/presentation");
  await expect(anna).not.toHaveURL(/\/presentation$/);
  const stranger = await as(browser, "Någon");
  expect((await stranger.request.get(file)).status()).toBe(404);
  await go(stranger, "/presentation");
  await expect(stranger).toHaveURL(/\/logga-in/);
});

test("the seller ticks off, approves the pictures and the text, all from the sale's own page", async ({ browser }) => {
  test.setTimeout(60_000);
  const sten = await invite(browser, "Sten Säljare", /^Säljare/, "Alvägen 1");
  const studio = await adam(browser, "salj-OBJ1");
  await studio.getByRole("button", { name: "Lägg in den vanliga planen" }).click();
  await expect(studio.getByRole("checkbox", { name: /Fotografering/ })).toBeVisible();
  await studio.getByLabel("Meddelande").fill("Fotografen kommer på torsdag.");
  await studio.getByRole("button", { name: "Skicka", exact: true }).click();
  await expect(studio.locator("main")).toContainText("Det du har skrivit");
  await studio.getByRole("button", { name: "Be säljaren läsa texten" }).click();
  await expect(studio.locator("main")).toContainText("Säljaren har inte svarat");
  await adam(browser, "hem-OBJ1.approval");
  const box = studio.locator("#approval");
  if (!(await box.evaluate((d: HTMLDetailsElement) => d.open))) await box.locator("> summary").click();
  await box.getByRole("button", { name: /^Be Sten titta/ }).click();
  await expect(box.getByText(/Svaret har inte kommit än/)).toBeVisible();

  await go(sten, "/mitt-rum");
  await expect(sten.locator("main")).toContainText(/\d saker väntar på dig/);
  await sten.getByRole("link", { name: "Öppna din försäljning" }).last().click();
  await expect(sten.locator("h1")).toHaveText("Din försäljning");
  await expect(sten.locator("main")).toContainText("Fotografen kommer på torsdag.");
  const step = sten.getByRole("checkbox").first();
  await step.check();
  await expect.poll(async () => (await stage.circle(studio)).steps.filter((s) => s.doneAt).length).toBe(1);

  const answer = async (button: string) => {
    // The innermost part that holds both the name and the button.
    const form = sten.locator("div, article").filter({ has: sten.getByRole("button", { name: button }) }).filter({ has: sten.getByLabel("Skriv ditt namn för att svara") }).last();
    await form.getByLabel("Skriv ditt namn för att svara").fill("Sten Säljare");
    await form.getByRole("button", { name: button }).click();
  };
  // What waits for an answer is named at the top, and leads to where it is given.
  const waits = (name: string) => sten.getByRole("button", { name, exact: true });
  await expect(waits("Titta på bilderna och svara")).toBeVisible();
  await waits("Läs texten och svara").click();
  await expect(sten.getByRole("heading", { name: "Texten om din bostad" })).toBeInViewport();
  await answer("Godkänn bilderna");
  await expect(waits("Titta på bilderna och svara")).toHaveCount(0);
  await expect(sten.getByText(/^Du godkände bilderna \d/)).toBeVisible();
  await sten.getByLabel("Vad ska ändras?").fill("Köket är från 2020, inte 2019.");
  await answer("Skicka önskemålet");
  await expect(sten.getByText(/^Du skickade ett önskemål \d/)).toBeVisible();
  await adam(browser);
  await expect(studio.locator("main")).toContainText("Sten Säljare vill ändra i texten om Alvägen 1");
  await expect(studio.locator("main")).toContainText("Köket är från 2020, inte 2019.");

  await adam(browser, "salj-OBJ1");
  await studio.getByRole("button", { name: "Be säljaren läsa igen" }).click();
  await expect(studio.locator("main")).toContainText("Säljaren har inte svarat");
  await sten.reload();
  await answer("Godkänn texten");
  await expect(sten.getByText(/^Du godkände texten \d/)).toBeVisible();
  const circle = await stage.circle(studio);
  expect(circle.textAnswers.at(-1)).toMatchObject({ name: "Sten Säljare", says: "yes" });
});

test("the interest is counted, and says nothing about anyone", async ({ browser }) => {
  const anna = await as(browser, "Anna");
  await go(anna, "/bostader/alvagen-1");
  await anna.waitForTimeout(400);
  await anna.request.post(`${stage.base}/api/me`, { headers: { origin: stage.base }, data: { do: "ask", id: crypto.randomUUID(), listingId: "OBJ1", kind: "question", text: "Hemlig fråga om hissen?" } });
  const sten = await as(browser, "Sten");
  await go(sten, "/forsaljning");
  await expect(sten.locator("main")).toContainText("gång har sidan öppnats");
  await expect(sten.locator("main")).toContainText("fråga har kommit in om bostaden");
  expect((await sten.content()) + (await me(sten))).not.toMatch(/Anna|anna@example|Hemlig fråga/);
  // Another client is not a seller of this home, and cannot do what a seller does.
  const step = (await stage.circle(await adam(browser))).steps.find((s) => s.who === "seller" && !s.doneAt)!;
  const tried = await anna.request.post(`${stage.base}/api/me`, { headers: { origin: stage.base }, data: { do: "step", id: step.id, done: true } });
  expect(tried.ok()).toBe(false);
  await go(anna, "/forsaljning");
  await expect(anna).not.toHaveURL(/\/forsaljning$/);
});

test("the book of value is the owner's alone", async ({ browser }) => {
  test.setTimeout(60_000);
  const karin = await as(browser, "Karin");
  await go(karin, "/vardeboken");
  await karin.getByLabel("Adress").fill("Provgatan 7");
  await karin.getByLabel("Område").selectOption({ label: "Täby" });
  await karin.getByLabel("Boarea, m²").fill("96");
  await karin.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(karin.getByRole("heading", { name: "Kvitton" })).toBeVisible();

  const year = new Date().getFullYear();
  await karin.getByRole("button", { name: "Lägg till ett kvitto" }).click();
  await karin.locator("input[type=file]").first().setInputFiles({ name: "kvitto.jpg", mimeType: "image/jpeg", buffer: await picture("#b9c7c3") });
  await expect(karin.getByText("Filen är med")).toBeVisible();
  await karin.getByLabel("Vad gäller det?").fill("Hemligt badkar");
  await karin.getByLabel("Belopp i kronor").fill("12 495");
  await karin.getByLabel("Datum").fill(`${year}-01-15`);
  await karin.getByRole("radio", { name: /^Reparation/ }).check();
  await karin.getByRole("button", { name: "Spara", exact: true }).first().click();
  await expect(karin.locator("main")).toContainText(/Kvitton för 12\s495\skr skulle kunna dras av/);
  await karin.getByRole("button", { name: "Prova brandvarnaren" }).click();
  await expect(karin.getByText("Dags nu")).toBeVisible();
  await karin.getByRole("button", { name: /^Klart/ }).click();
  await expect(karin.getByText(/^Dags \d/)).toBeVisible();

  const file = new URL((await karin.getByRole("link", { name: /^Öppna kvittot/ }).getAttribute("href"))!, stage.base).href;
  expect((await karin.request.get(file)).status()).toBe(200);
  const studio = await adam(browser, `kund-${kept.karin}`);
  await expect(studio.locator("main")).toContainText("Har en Värdebok");
  for (const other of [studio, await as(browser, "Anna"), await as(browser, "Någon")]) expect((await other.request.get(file)).status()).toBe(404);
  const all = JSON.stringify(await stage.circle(studio));
  expect(all).not.toContain("Hemligt badkar");
  expect(all).not.toContain("12495");
  await karin.getByRole("link", { name: "Räkna på en försäljning" }).click();
  await expect(karin.getByLabel(/förbättringar|Förbättringar/).first()).toHaveValue(/12.?495/);
});

test("a tip is told to Adam, and not to the one who gave it", async ({ browser }) => {
  const karin = await as(browser, "Karin");
  await go(karin, "/mitt-rum");
  await karin.evaluate(() => Object.defineProperty(navigator, "share", { value: async () => {}, configurable: true }));
  await karin.getByRole("button", { name: "Dela länken" }).click();
  const link = await karin.getByText(/\?tips=/).innerText();
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(link);
  // It is still known after a look around.
  await expect.poll(() => friend.evaluate(() => Object.keys(sessionStorage).join())).toContain("tip");
  await friend.goto(`${stage.base}/bostader`);
  await friend.goto(`${stage.base}/#nyckeln`);
  await friend.getByLabel("Namn").fill("Frida Fiktiv");
  await friend.getByLabel("E-post eller telefon").fill("frida@example.se");
  await friend.getByRole("button", { name: "Begär tillträde", exact: true }).click();
  await expect(friend.getByText("Tack, Adam hör av sig")).toBeVisible();
  const studio = await adam(browser);
  await expect(studio.locator("article", { hasText: "Frida Fiktiv" })).toContainText("Tips från Karin Kajuta");
  expect(await me(karin)).not.toContain("Frida");
  await adam(browser, "mal");
  const goals = studio.locator("main");
  await expect(goals).toContainText("Aktiva Värdeböcker");
  await expect(goals).toContainText("Tid för en presentation");
  await friend.context().close();
});

test("the morning letter gathers the day, and goes out only once and only when Adam wants it", async ({ browser }) => {
  const call = async (key = KEY) => fetch(`${stage.base}/api/morgon`, { headers: { authorization: `Bearer ${key}` } });
  expect((await call("fel-nyckel")).status).toBe(404);
  const studio = await adam(browser, "morgon");
  await expect(studio.locator("main")).toContainText("Nya förfrågningar");
  await expect(studio.locator("main")).toContainText("Hemlig fråga om hissen?");
  const letters = async () => (await stage.circle(studio)).messages.filter((m) => m.kind === "morning").length;
  await call();
  expect(await letters(), "it is off until Adam turns it on").toBe(0);
  await studio.getByRole("checkbox", { name: /^Få brevet/ }).check();
  await expect.poll(async () => (await stage.circle(studio)).rules.morning).toBe(true);
  const first = await (await call()).json();
  await call();
  expect(await letters()).toBe(first.status === "early" ? 0 : 1);
});

const looks = [
  ["Adam", "/studio#start", "dark"],
  ["Adam", "/studio#intag", "light"],
  ["Adam", "/studio#intag-nytt", "dark"],
  ["Adam", "/studio#intag-intake", "light"],
  ["Adam", "/en/studio#intag-intake", "dark"],
  ["Adam", "/studio#prov-intake", "light"],
  ["Adam", "/studio#salj-OBJ1", "dark"],
  ["Adam", "/en/studio#salj-OBJ1", "light"],
  ["Adam", "/studio#morgon", "light"],
  ["Adam", "/studio#mal", "dark"],
  ["Adam", "/studio#kund-karin", "light"],
  ["Karin", "/presentation", "light"],
  ["Karin", "/en/presentation", "dark"],
  ["Karin", "/mitt-rum", "dark"],
  ["Karin", "/vardeboken", "light"],
  ["Karin", "/en/vardeboken", "dark"],
  ["Sten", "/mitt-rum", "light"],
  ["Sten", "/forsaljning", "dark"],
  ["Sten", "/en/forsaljning", "light"],
] as const;
test("every new page is whole and accessible, in both lights and languages", async ({ browser }) => {
  test.setTimeout(120_000);
  await adam(browser);
  for (const [who, path, look] of looks) {
    const page = await as(browser, who);
    const problems: string[] = [];
    const note = (e: Error) => problems.push(e.message);
    page.on("pageerror", note);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await go(page, "/robots.txt");
    await page.evaluate((l) => localStorage.setItem("ljuset.appearance.v1", l), look);
    await go(page, path.replace("-intake", `-${kept.intake}`).replace("kund-karin", `kund-${kept.karin}`));
    await expect(page.locator("h1").first()).toBeVisible();
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await expect.soft(page.locator("h1"), `${who} ${path}`).toHaveCount(1);
    expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${who} ${path} fits the screen`).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`), `${who} ${path}`).toEqual([]);
    expect.soft(problems, `${who} ${path}`).toEqual([]);
    page.off("pageerror", note);
  }
});
