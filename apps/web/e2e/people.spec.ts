import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { Stage } from "./stage";

/** The promises of stage 3: a key, a room, a viewing and a preview. Made-up people and homes only. */
test.describe.configure({ mode: "serial" });
test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to run the whole chain.");

const stage = new Stage();
const PAUSE = 80;
test.beforeAll(async ({}, info) => {
  info.setTimeout(60_000);
  await stage.open(3260 + Number(process.env.PORT_OFFSET ?? 0) + info.parallelIndex);
  stage.agency.put("OBJ1", { StreetAddress: "ALVÄGEN 1", slug: { current: "alvagen-1-al-obj1" } });
  stage.agency.put("OBJ2", { StreetAddress: "BJÖRKVÄGEN 2", slug: { current: "bjorkvagen-2-al-obj2" } });
  expect((await stage.read()).status).toBe("ok");
});
test.afterAll(() => stage.close());

/** One browser each, as in life. */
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
const status = async (page: Page, path: string) => (await page.goto(stage.base + path))!.status();
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible();
/** Counts what Adam's thumb does. Typing a name is not a tap. */
function thumb(page: Page) {
  let taps = 0;
  return { tap: async (name: string | RegExp, role: "link" | "button" = "button") => (taps++, page.getByRole(role, { name }).first().click()), taps: () => taps };
}
const people = { anna: "", sten: "" };

test("a visitor sees the short version, and the rest is not even sent", async ({ page }) => {
  expect(await status(page, "/bostader/alvagen-1")).toBe(200);
  await expect(page.getByRole("heading", { name: "Dörren står på glänt" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Årsredovisning 2024", exact: true })).toHaveCount(0);
  expect(await page.content()).not.toContain("/document/OBJ1");
  await status(page, "/en/bostader/alvagen-1");
  await expect(page.getByRole("link", { name: "Request access" }).first()).toBeVisible();
  for (const closed of ["/mitt-rum", "/konto"]) {
    await page.goto(stage.base + closed);
    await expect(page).toHaveURL(/\/logga-in/);
  }
});

test("a request from the site reaches Adam's desk, and becomes an invitation", async ({ browser }) => {
  const stranger = await as(browser, "Någon");
  await stranger.goto(`${stage.base}/#nyckeln`);
  await stranger.getByLabel("Namn").fill("Petra Påhittad");
  await stranger.getByLabel("E-post eller telefon").fill("petra@example.se");
  await stranger.getByRole("button", { name: "Begär tillträde", exact: true }).click();
  await expect(stranger.getByText("Tack, Adam hör av sig")).toBeVisible();
  const studio = await adam(browser);
  const wish = studio.locator("article", { hasText: "Petra Påhittad. Vill ha en nyckel" });
  await expect(wish).toContainText("Har inte sagt ja till nyheter");
  await wish.getByRole("link", { name: "Bjud in" }).click();
  await expect(studio.getByLabel("Namn")).toHaveValue("Petra Påhittad");
  await expect(studio.getByLabel("E-post")).toHaveValue("petra@example.se");
  await studio.getByRole("button", { name: "Skapa nyckeln" }).click();
  await expect(studio.locator("h1")).toHaveText("Nyckeln till Petra Påhittad är klar");
  await adam(browser);
  await expect(wish).toHaveCount(0);
});

test("Adam invites a client in three taps, and the key opens her room", async ({ browser }) => {
  const studio = await adam(browser);
  const t = thumb(studio);
  await t.tap("Kunder", "link");
  await t.tap("Bjud in", "link");
  await studio.getByLabel("Namn").fill("Anna Exempel");
  await studio.getByLabel("E-post").fill("anna@example.se");
  await t.tap("Skapa nyckeln");
  await expect(studio.locator("h1")).toHaveText("Nyckeln till Anna Exempel är klar");
  expect(t.taps()).toBeLessThanOrEqual(3);
  const link = await studio.getByText(/\/nyckel\//).first().innerText();
  people.anna = (await stage.circle(studio)).people.find((p) => p.name === "Anna Exempel")!.id;
  expect(JSON.stringify(await stage.circle(studio)), "the key itself is kept nowhere").not.toContain(link.split("/").pop()!);

  const anna = await as(browser, "Anna");
  await anna.goto(link);
  await expect(anna.locator("h1")).toHaveText("Anna, här är din nyckel");
  await anna.reload();
  await anna.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(anna.locator("h1")).toHaveText("Annas rum");
  expect(await status(anna, "/bostader/alvagen-1")).toBe(200);
  await expect(anna.getByRole("heading", { name: "Dörren står på glänt" })).toHaveCount(0);
  const paper = anna.getByRole("link", { name: "Årsredovisning 2024", exact: true });
  expect((await anna.request.get(new URL((await paper.getAttribute("href"))!, stage.base).href)).headers()["content-type"]).toBe("application/pdf");
  const stranger = await as(browser, "Någon");
  expect((await stranger.request.get(`${stage.base}/api/studio/circle`)).status()).toBe(401);
  expect((await anna.request.get(`${stage.base}/api/studio/circle`)).status(), "a client is not staff").toBe(401);
});

test("what Adam puts in the room is there for her, and his own notes are not", async ({ browser }) => {
  const studio = await adam(browser, `kund-${people.anna}`);
  await studio.getByLabel("Lägg till en bostad").selectOption({ label: "Björkvägen 2" });
  await studio.getByLabel("Vad du vill säga om Björkvägen 2").fill("Titta på ljuset i köket.");
  await studio.getByRole("button", { name: "Spara", exact: true }).first().click();
  await saved(studio);
  await studio.getByLabel("Om kunden").fill("Hemlig anteckning");
  await studio.getByRole("button", { name: "Spara", exact: true }).first().click();
  await expect.poll(async () => (await stage.circle(studio)).cards[0]?.note).toBe("Hemlig anteckning");

  const anna = await as(browser, "Anna");
  await anna.goto(`${stage.base}/mitt-rum`);
  await expect(anna.locator("article")).toContainText("Titta på ljuset i köket.");
  expect(await anna.content()).not.toContain("Hemlig");
  expect(await (await anna.request.get(`${stage.base}/api/me`)).text()).not.toContain("Hemlig");
  await anna.getByLabel("Gäller").selectOption({ label: "Björkvägen 2" });
  await anna.getByLabel("Din fråga").fill("När är nästa visning?");
  await anna.getByRole("button", { name: "Skicka frågan" }).click();
  await expect(anna.getByText("Adam har fått frågan.")).toBeVisible();

  await adam(browser);
  await expect(studio.getByRole("heading", { name: "Anna Exempel frågar" })).toBeVisible();
  await studio.getByLabel("Ditt svar").fill("På söndag.");
  await studio.getByRole("button", { name: "Svara" }).click();
  await expect(studio.getByRole("heading", { name: "Anna Exempel frågar" })).toHaveCount(0);
  await anna.reload();
  await expect(anna.getByText("På söndag.")).toBeVisible();
});

test("from the QR code at the viewing to the whole presentation in under thirty seconds", async ({ browser }) => {
  test.setTimeout(60_000);
  const studio = await adam(browser, "visningar");
  await studio.getByLabel("Visa en annan bostad i dag").selectOption({ label: "Alvägen 1" });
  await expect(studio.locator("h1")).toHaveText("Alvägen 1");
  await studio.getByRole("button", { name: "Visa QR-koden" }).click();
  await expect(studio.getByRole("dialog").getByRole("img", { name: "Visa QR-koden" })).toBeVisible();
  const code = (await stage.circle(studio)).keys.find((k) => k.kind === "viewing")!.code!;
  await studio.getByRole("button", { name: "Stäng" }).click();

  // A telephone in a stairwell: slow, and typed on by hand.
  const guest = await as(browser, "Vera");
  const line = await guest.context().newCDPSession(guest);
  await line.send("Network.enable");
  await line.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 93_750 });
  const start = Date.now();
  await guest.goto(`${stage.base}/nyckel/${code}`);
  await guest.getByLabel("Namn").pressSequentially("Vera Visning", { delay: PAUSE });
  await guest.getByLabel("E-post eller telefon").pressSequentially("070-123 45 67", { delay: PAUSE });
  await guest.getByRole("button", { name: "Checka in" }).click();
  await expect(guest.getByRole("link", { name: "Öppna visningspasset" })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => guest.locator("main img").first().evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  const took = (Date.now() - start) / 1000;
  test.info().annotations.push({ type: "seconds", description: took.toFixed(1) });
  expect(took).toBeLessThan(30);
  await line.detach();

  await expect(guest.locator("h1")).toHaveText("Alvägen 1");
  const pass = guest.locator("#visningspass");
  await pass.getByLabel("Prova vattentrycket i kök och bad").check();
  await pass.getByLabel("Dina anteckningar").fill("Bra tryck, lite dragigt.");
  await expect(pass.getByText("Sparat", { exact: true })).toBeVisible();
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#C79A6B" } }).jpeg().toBuffer();
  await pass.getByLabel("Lägg till bilder").setInputFiles([{ name: "köket.jpg", mimeType: "image/jpeg", buffer: photo }]);
  await expect.poll(() => pass.getByRole("img", { name: "Din bild 1" }).evaluate((el: HTMLImageElement) => el.naturalWidth).catch(() => 0)).toBeGreaterThan(0);
  const picture = await pass.getByRole("img", { name: "Din bild 1" }).getAttribute("src");
  await pass.getByLabel("Jag är intresserad").check();
  await pass.getByRole("button", { name: "Skicka till Adam" }).click();
  await expect(pass.getByText("Adam har fått ditt svar.")).toBeVisible();
  await guest.reload();
  await expect(pass.getByLabel("Dina anteckningar")).toHaveValue("Bra tryck, lite dragigt.");
  await expect(pass.getByLabel("Prova vattentrycket i kök och bad")).toBeChecked();
  expect((await studio.request.get(stage.base + picture!)).status(), "her own pictures are hers").not.toBe(200);
  // The home she stands in is open, the others are still ajar.
  await guest.goto(`${stage.base}/bostader/bjorkvagen-2`);
  await expect(guest.getByRole("heading", { name: "Dörren står på glänt" })).toBeVisible();

  await expect(studio.getByRole("heading", { name: "Här nu (1)" })).toBeVisible({ timeout: 10_000 });
  await expect(studio.getByText("Kunden svarade: intresserad")).toBeVisible();
  expect(JSON.stringify(await stage.circle(studio))).not.toContain("dragigt");
  await studio.getByRole("radio", { name: "Intresserad", exact: true }).check({ force: true });
  await expect.poll(async () => (await stage.circle(studio)).observations[0]?.interest).toBe("yes");
  await studio.getByRole("button", { name: "Lägg i utskick" }).click();
  await expect(studio.getByText("Alla är uppföljda.")).toBeVisible();
});

test("a paused client is out at once, and both that and removing her takes three taps at most", async ({ browser }) => {
  const anna = await as(browser, "Anna");
  let studio = await adam(browser);
  let t = thumb(studio);
  await t.tap("Kunder", "link");
  await t.tap(/^Anna Exempel/, "link");
  await t.tap("Pausa");
  await expect(studio.getByRole("button", { name: "Öppna igen" })).toBeVisible();
  expect(t.taps()).toBeLessThanOrEqual(3);
  await anna.goto(`${stage.base}/mitt-rum`);
  await expect(anna).toHaveURL(/\/logga-in/);
  await studio.getByRole("button", { name: "Öppna igen" }).click();
  await expect(studio.getByRole("button", { name: "Pausa" })).toBeVisible();

  studio = await adam(browser);
  t = thumb(studio);
  await t.tap("Kunder", "link");
  await t.tap(/^Vera Visning/, "link");
  await t.tap("Ta bort");
  await expect(studio.getByText("Allt om kunden raderas om tio minuter.")).toBeVisible();
  expect(t.taps()).toBeLessThanOrEqual(3);
  const vera = await as(browser, "Vera");
  await vera.goto(`${stage.base}/bostader/alvagen-1`);
  await expect(vera.getByRole("heading", { name: "Dörren står på glänt" })).toBeVisible();
  await studio.getByRole("button", { name: "Ångra" }).click();
  await expect(studio.getByRole("button", { name: "Pausa" })).toBeVisible();
});

test("she signs in by herself with a link, and then with a passkey", async ({ browser }) => {
  const anna = await as(browser, "Anna");
  // When Adam opens again she is where she was. This time she leaves by herself.
  await anna.goto(`${stage.base}/konto`);
  await anna.getByRole("button", { name: "Logga ut" }).click();
  await expect(anna).toHaveURL(`${stage.base}/`);
  await anna.goto(`${stage.base}/logga-in`);
  const send = anna.getByRole("button", { name: "Skicka länken" });
  await anna.getByLabel("E-post").fill("inte en adress");
  await send.click();
  await expect(anna.getByText("Kontrollera e-postadressen.")).toBeVisible();
  const said: string[] = [];
  for (const email of ["okand@example.se", "anna@example.se"]) {
    await anna.goto(`${stage.base}/logga-in`);
    await anna.getByLabel("E-post").fill(email);
    await send.click();
    await expect(anna.locator("h1")).toHaveText("Titta i din e-post");
    said.push((await anna.locator("main").innerText()).replace(email, ""));
  }
  expect(said[0], "nobody can find out who is a client").toBe(said[1]);

  const studio = await adam(browser, "utskick");
  await expect(studio.getByRole("link", { name: "Öppna länken" })).toHaveCount(1);
  await anna.goto((await studio.getByRole("link", { name: "Öppna länken" }).getAttribute("href"))!);
  await expect(anna.locator("h1")).toHaveText("Välkommen tillbaka, Anna");
  await anna.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(anna.locator("h1")).toHaveText("Annas rum");

  const cdp = await anna.context().newCDPSession(anna);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await anna.goto(`${stage.base}/konto`);
  await anna.getByRole("button", { name: "Lägg till en passkey" }).click();
  await expect(anna.getByText(/Tillagd/)).toBeVisible();
  await anna.getByRole("button", { name: "Logga ut" }).click();
  await expect(anna).toHaveURL(`${stage.base}/`);
  await anna.goto(`${stage.base}/logga-in`);
  await anna.getByRole("button", { name: "Logga in med passkey" }).click();
  await expect(anna.locator("h1")).toHaveText("Annas rum");
});

test("a home is shown early only by the rules, with the seller's written yes, and is shut at once", async ({ browser }) => {
  test.setTimeout(60_000);
  const studio = await adam(browser, "ny");
  await studio.getByLabel("Adress").fill("Hemliga vägen 3");
  const pictures = studio.locator("details", { has: studio.getByRole("heading", { name: "Bilder", exact: true }) });
  if (!(await pictures.evaluate((d: HTMLDetailsElement) => d.open))) await pictures.locator("summary").click();
  const photo = await sharp({ create: { width: 1500, height: 1000, channels: 3, background: "#2F4A5C" } }).jpeg().toBuffer();
  await pictures.getByLabel("Lägg till bilder").setInputFiles([{ name: "kök.jpg", mimeType: "image/jpeg", buffer: photo }]);
  await expect(pictures.getByRole("button", { name: /^Ändra:/ })).toBeVisible();
  await studio.getByRole("button", { name: "Spara", exact: true }).click();
  await saved(studio);
  const home = studio.url().split("#hem-")[1]!;
  const preview = studio.locator("#preview");
  await preview.locator("summary").click();
  await expect(preview).toContainText("Avstängd");

  await adam(browser, "regler");
  await studio.getByLabel("Tillåt förhandsvisning").check();
  await studio.getByLabel("Högst antal dagar").fill("400");
  await studio.getByRole("button", { name: "Spara reglerna" }).click();
  await expect.poll(async () => (await stage.circle(studio)).rules.preview).toBeUndefined();
  await studio.getByLabel("Högst antal dagar").fill("14");
  await studio.getByRole("button", { name: "Spara reglerna" }).click();
  await expect.poll(async () => (await stage.circle(studio)).rules.preview?.days).toBe(14);

  await adam(browser, "bjud-in");
  await studio.getByLabel("Namn").fill("Sten Säljare");
  await studio.getByLabel("E-post").fill("sten@example.se");
  await studio.getByRole("radio", { name: /^Säljare/ }).check();
  await studio.getByLabel("Vilken bostad?").selectOption({ label: "Hemliga vägen 3" });
  await studio.getByRole("button", { name: "Skapa nyckeln" }).click();
  const link = await studio.getByText(/\/nyckel\//).first().innerText();
  await adam(browser, `hem-${home}`);
  await preview.locator("summary").click();
  await expect(preview).toContainText("Säljaren har inte svarat");
  await expect(preview.getByRole("button", { name: "Starta förhandsvisningen" })).toHaveCount(0);

  const sten = await as(browser, "Sten");
  await sten.goto(link);
  await sten.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(sten.getByRole("heading", { name: "Din försäljning" })).toBeVisible();
  const sale = sten.locator("article", { hasText: "Hemliga vägen 3" });
  const [picture, words] = [(await sale.locator("img").boundingBox())!, (await sale.getByRole("heading").boundingBox())!];
  expect(picture.y + picture.height <= words.y || picture.x + picture.width <= words.x, "the picture leaves the address free").toBe(true);
  await sale.getByRole("link", { name: "Öppna din försäljning" }).last().click();
  await expect(sten.getByText(/färre spekulanter ser bostaden .* kan påverka priset/)).toBeVisible();
  await sten.getByRole("button", { name: "Ja, det är okej" }).click();
  await expect(sten.getByText("Skriv ditt namn.")).toBeVisible();
  await sten.getByLabel("Skriv ditt namn för att svara").fill("Sten Säljare");
  await sten.getByRole("button", { name: "Ja, det är okej" }).click();
  await expect(sten.getByText(/^Du sa ja \d/)).toBeVisible();

  const anna = await as(browser, "Anna");
  const stranger = await as(browser, "Någon");
  expect(await status(anna, "/bostader/hemliga-vagen-3")).toBe(404);
  await adam(browser, `hem-${home}`);
  await preview.locator("summary").click();
  await expect(preview).toContainText("Sten Säljare sa ja");
  await preview.getByLabel("Pågår till").fill(new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" }));
  await preview.getByRole("button", { name: "Starta förhandsvisningen" }).click();
  await expect(preview.getByRole("button", { name: "Avsluta nu" })).toBeVisible();

  expect(await status(anna, "/bostader/hemliga-vagen-3")).toBe(200);
  await expect(anna.locator("main")).toContainText("inte ett löfte om att få köpa");
  await anna.goto(`${stage.base}/mitt-rum`);
  await expect(anna.locator("article", { hasText: "Hemliga vägen 3" })).toContainText("Förhandsvisning till");
  expect(await status(stranger, "/bostader/hemliga-vagen-3")).toBe(404);
  await stranger.goto(`${stage.base}/bostader`);
  expect(await stranger.content()).not.toContain("Hemliga");
  expect(await (await stranger.request.get(`${stage.base}/api/portal/sv`)).text()).not.toContain("Hemliga");
  await preview.getByRole("button", { name: "Avsluta nu" }).click();
  await expect(preview).toContainText("Avslutades");
  expect(await status(anna, "/bostader/hemliga-vagen-3")).toBe(404);
});

test("an assistant does what Adam has switched on, and nothing more", async ({ browser }) => {
  const studio = await adam(browser, "bjud-in");
  await studio.getByLabel("Namn").fill("Asta Assistent");
  await studio.getByRole("radio", { name: /^Assistent/ }).check();
  await studio.getByLabel("Visningar", { exact: true }).check();
  await studio.getByRole("button", { name: "Skapa nyckeln" }).click();
  const link = await studio.getByText(/\/nyckel\//).first().innerText();
  const asta = await as(browser, "Asta");
  await asta.goto(link);
  await asta.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(asta.locator("h1"), "her key is only the first lock").toHaveText("Ett lås till");
  const cdp = await asta.context().newCDPSession(asta);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await asta.getByRole("button", { name: "Använd fingeravtryck, ansikte eller skärmlås" }).click();
  await expect(asta.getByRole("link", { name: "Visningar", exact: true })).toBeVisible();
  for (const shut of ["Kunder", "Bostäder"]) await expect(asta.getByRole("link", { name: shut, exact: true })).toHaveCount(0);
  const act = (command: object) => asta.request.post(`${stage.base}/api/studio/circle`, { data: command });
  expect((await act({ do: "state", id: people.anna, state: "leaving" })).status()).toBe(403);
  expect((await act({ do: "rules", rules: {} })).status()).toBe(403);
  expect((await asta.request.get(`${stage.base}/api/studio/circle`)).ok()).toBe(true);
  expect(JSON.stringify(await stage.circle(asta))).not.toContain("Hemlig anteckning");
});

const looks = [
  ["Adam", "/studio#kunder", "light"],
  ["Adam", "/studio#bjud-in", "dark"],
  ["Adam", "/studio#kund-anna", "light"],
  ["Adam", "/studio#visningar", "dark"],
  ["Adam", "/studio#visning-OBJ1.i-dag", "light"],
  ["Adam", "/studio#mer", "dark"],
  ["Adam", "/studio#utskick", "light"],
  ["Adam", "/studio#regler", "dark"],
  ["Adam", "/studio#sakerhet", "light"],
  ["Adam", "/en/studio#kund-anna", "dark"],
  ["Anna", "/mitt-rum", "light"],
  ["Anna", "/en/mitt-rum", "dark"],
  ["Anna", "/konto", "dark"],
  ["Anna", "/en/konto", "light"],
  ["Sten", "/mitt-rum", "dark"],
  ["Vera", "/bostader/alvagen-1", "light"],
  ["Vera", "/en/bostader/alvagen-1", "dark"],
  ["Någon", "/bostader/alvagen-1", "dark"],
  ["Någon", "/logga-in", "light"],
  ["Någon", "/nyckel/finns-inte", "light"],
  ["Någon", "/nyckel/skylten", "light"],
  ["Någon", "/en/nyckel/skylten", "light"],
] as const;
test("every page for people is whole and accessible, in both lights and languages", async ({ browser }) => {
  test.setTimeout(120_000);
  const studio = await adam(browser);
  const code = (await stage.circle(studio)).keys.find((k) => k.kind === "viewing")!.code!;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
  for (const [who, path, look] of looks) {
    const page = await as(browser, who);
    const problems: string[] = [];
    const note = (e: Error) => problems.push(e.message);
    page.on("pageerror", note);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`${stage.base}/robots.txt`);
    await page.evaluate((l) => localStorage.setItem("ljuset.appearance.v1", l), look);
    await page.goto(stage.base + path.replace("anna", people.anna).replace("skylten", code).replace("i-dag", today));
    await expect(page.locator("h1").first()).toBeVisible();
    await page.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    // Not "networkidle": a prefetch answered from the browser's own cache is never reported as finished.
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

test("she takes everything with her, and then there is nothing left", async ({ browser }) => {
  const anna = await as(browser, "Anna");
  await anna.goto(`${stage.base}/konto`);
  await anna.getByLabel("När Adam svarar på en fråga, E-post").uncheck();
  await anna.getByRole("button", { name: "Spara", exact: true }).click();
  await saved(anna);
  const [file] = await Promise.all([anna.waitForEvent("download"), anna.getByRole("button", { name: "Hämta allt vi har om dig" }).click()]);
  const all = await new Response((await file.createReadStream()) as unknown as ReadableStream).text();
  expect(all).toContain("När är nästa visning?");
  expect(all).not.toContain("Hemlig anteckning");
  await anna.getByRole("button", { name: "Radera mitt konto" }).click();
  await anna.getByRole("button", { name: "Ja, radera allt" }).click();
  await expect(anna).toHaveURL(`${stage.base}/`);
  const studio = await adam(browser);
  expect(JSON.stringify(await stage.circle(studio))).not.toMatch(/Anna|anna@example/);
  await anna.goto(`${stage.base}/mitt-rum`);
  await expect(anna).toHaveURL(/\/logga-in/);
});
