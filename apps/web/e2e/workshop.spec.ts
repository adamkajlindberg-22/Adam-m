import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import type { Library } from "@ljuset/domain";
import sharp from "sharp";
import { Stage } from "./stage";

/** The promises of stage 5: Adam takes a home from raw pictures to a finished page by himself, and no label can be got around. */
test.describe.configure({ mode: "serial" });
test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to run the whole chain.");

const stage = new Stage();
test.beforeAll(async ({}, info) => {
  info.setTimeout(60_000);
  await stage.open(3310 + Number(process.env.PORT_OFFSET ?? 0) + info.parallelIndex);
});
test.afterAll(() => stage.close());

/** A room drawn for the tests: a wall, a window, a floor and a sofa. */
const room = (wall: string, sofa: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${wall}"/><stop offset="1" stop-color="#fff" stop-opacity=".5"/></linearGradient></defs><rect width="1800" height="1200" fill="#d9d6cf"/><rect width="1800" height="820" fill="url(#g)"/><rect y="820" width="1800" height="380" fill="#8a6b4c"/><rect x="1150" y="180" width="420" height="430" fill="#bcd6ea" stroke="#fff" stroke-width="22"/><rect x="260" y="640" width="640" height="260" fill="${sofa}"/></svg>`,
    ),
  )
    .jpeg({ quality: 88 })
    .toBuffer();

const browsers = new Map<string, Page>();
const as = async (browser: Browser, name: string) => browsers.get(name) ?? (browsers.set(name, await (await browser.newContext()).newPage()), browsers.get(name)!);
async function studio(page: Page, view: string, prefix = "") {
  await stage.asAdam(page.context());
  await page.goto("about:blank");
  await page.goto(`${stage.base}${prefix}/studio#${view}`);
  await expect(page.locator("main h1")).toBeVisible();
}
const library = async (page: Page) => (await page.request.get(`${stage.base}/api/studio`)).json() as Promise<Library>;
const layer = async (page: Page) => (await library(page)).edits.find((e) => e.id === home)!;
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible();
};
const status = async (page: Page, path: string) => (await page.goto(stage.base + path))!.status();
const step = (page: Page, name: string) => page.locator("section[aria-labelledby=steps] li").filter({ has: page.locator("strong", { hasText: new RegExp(`^${name}$`) }) });
const canvas = (page: Page) => page.locator("main canvas[role=img]");
/** A finger or a mouse, whichever the screen is made for. */
async function drag(page: Page, on: Locator, from: [number, number], to: [number, number], touch: boolean) {
  await on.scrollIntoViewIfNeeded();
  const b = (await on.boundingBox())!;
  const at = ([x, y]: [number, number]) => ({ x: b.x + (b.width * x) / 100, y: b.y + (b.height * y) / 100 });
  const [a, z] = [at(from), at(to)];
  const way = [0.2, 0.5, 0.8, 1].map((p) => ({ x: a.x + (z.x - a.x) * p, y: a.y + (z.y - a.y) * p }));
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a] });
    for (const p of way) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [p] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } else {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    for (const p of way) await page.mouse.move(p.x, p.y);
    await page.mouse.up();
  }
}
let home = "";
const pictures: string[] = [];

test("three raw pictures become a draft, and the list says what is left", async ({ page }) => {
  await studio(page, "ny");
  await page.getByLabel("Adress").fill("Provgatan 9");
  await page.getByLabel("Pris", { exact: true }).fill("3 400 000");
  await page.locator("#size > summary").click();
  await page.getByLabel("Boarea", { exact: false }).first().fill("61");
  await page.getByLabel("Rum", { exact: true }).fill("2");
  const box = page.locator("#pictures");
  if (!(await box.evaluate((d: HTMLDetailsElement) => d.open))) await box.locator("summary").click();
  const files = await Promise.all([room("#c9b79c", "#7a4b52"), room("#b9c4c0", "#40566b"), room("#d8cbb8", "#667a58")]);
  await box.getByLabel("Lägg till bilder").setInputFiles(files.map((buffer, i) => ({ name: `ra-${i + 1}.jpg`, mimeType: "image/jpeg", buffer })));
  // Each picture is made in several sizes, which takes a moment when the computer is busy with other tests.
  await expect(box.getByRole("button", { name: /^Ändra:/ })).toHaveCount(3, { timeout: 20_000 });
  for (const [name, alt] of [["Vardagsrum", "Vardagsrum med soffa"], ["Sovrum", "Sovrum med fönster"], ["Kök", "Kök med trägolv"]]) {
    await box.getByRole("button", { name: /^Ändra: Inget rum valt/ }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Spara bostaden först")).toBeVisible();
    await dialog.getByLabel("Rum", { exact: true }).selectOption({ label: "Nytt rum" });
    await dialog.getByLabel("Rummets namn").fill(name!);
    await dialog.getByLabel("Beskriv bilden").fill(alt!);
    await dialog.getByRole("button", { name: "Klar" }).click();
  }
  await save(page);
  await expect(page.locator("h1")).toHaveText("Provgatan 9");
  home = decodeURIComponent(new URL(page.url()).hash).replace("#hem-", "");
  const { rooms } = await layer(page);
  for (const name of ["Vardagsrum", "Sovrum", "Kök"]) pictures.push(rooms!.find((r) => r.label === name)!.media[0]!);
  await expect(step(page, "Uppgifter")).toContainText("Saknas: byggår, område");
  await expect(step(page, "Bilder")).toHaveAttribute("data-state", "done");
  await expect(step(page, "Texter")).toContainText("Rubrik eller objektstext saknas");
  await expect(step(page, "Visa")).toHaveAttribute("data-state", "todo");
  expect(await status(page, "/bostader/provgatan-9")).toBe(404);
});

test("light is changed, undone and saved, and the original stays as it was", async ({ page }) => {
  const before = await library(page).catch(() => undefined);
  expect(before, "nothing is told to a stranger").not.toHaveProperty("media");
  await studio(page, `bild-${home}.${pictures[0]}`);
  const original = (await library(page)).media[pictures[0]!]!;
  await expect(canvas(page)).toBeVisible();
  const look = () => canvas(page).evaluate((c: HTMLCanvasElement) => [...c.getContext("2d")!.getImageData(c.width >> 2, c.height >> 2, 1, 1).data].join());
  await expect.poll(look).not.toBe("0,0,0,0");
  const first = await look();
  const slider = page.getByLabel("Ljusstyrka");
  await slider.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
  await expect.poll(look).not.toBe(first);
  await expect(page.getByText("Ingen märkning behövs")).toBeVisible();
  const changed = await slider.inputValue();
  await page.getByRole("button", { name: "Ångra", exact: true }).click();
  await expect(slider).toHaveValue("0");
  await expect.poll(look).toBe(first);
  await page.getByRole("button", { name: "Gör om", exact: true }).click();
  await expect(slider).toHaveValue(changed);
  await page.getByRole("button", { name: "Spara bilden" }).click();
  await expect(page.getByText("Sparad. Originalet finns kvar.")).toBeVisible();
  const after = await library(page);
  expect(after.media[pictures[0]!]).toEqual(original);
  const version = Object.values(after.versions).find((v) => v.of === pictures[0])!;
  expect(version.label).toBeUndefined();
  expect(version.by).toBeTruthy();
});

test("a ready look is one press, and the next picture is one more", async ({ page }) => {
  await studio(page, `bild-${home}.${pictures[1]}`);
  await expect(canvas(page)).toBeVisible();
  const reel = page.getByRole("list", { name: "Bostadens bilder" });
  await expect(reel.getByRole("link")).toHaveCount(3);
  await page.getByRole("button", { name: "Varm", exact: true }).click();
  await expect(page.getByText("Ingen märkning behövs")).toBeVisible();
  // The keyboard undoes and does again.
  const next = page.getByRole("button", { name: "Spara och nästa" });
  await expect(next).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(next).toHaveCount(0);
  await page.keyboard.press("Control+Shift+z");
  await next.click();
  await expect(page).toHaveURL(new RegExp(`${pictures[2]}$`));
  const { versions } = await library(page);
  expect(Object.values(versions).filter((v) => v.of === pictures[1])).toHaveLength(1);
});

test("a post is made of the home's own facts, and goes nowhere by itself", async ({ page }) => {
  await studio(page, `inlagg-${home}`);
  await expect(page.locator("h1")).toHaveText("Inlägg och skyltar");
  await expect(canvas(page).first()).toBeVisible();
  const text = page.getByLabel("Gjord av bostadens uppgifter. Ändra fritt.");
  await expect(text).toHaveValue(/Provgatan 9/);
  await expect(text).toHaveValue(/3\s400\s000\skr/);
  // The page is not open yet, so the post must not lead there.
  await expect(text).not.toHaveValue(/https?:/);
  await expect(page.getByText("Inget läggs ut härifrån.")).toBeVisible();
  await text.fill(`${await text.inputValue()}\nHavsutsikt från alla rum.`);
  await expect(page.getByText("Havsutsikt från alla rum.").last()).toBeVisible();
  await expect(page.getByText(/Det här har inget stöd i uppgifterna/)).toBeVisible();
  await page.getByText("Skylt", { exact: true }).click();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Hämta som PDF" }).click();
  expect((await file).suggestedFilename()).toMatch(/provgatan-9.*\.pdf$/);
});

test("everything in the Studio is found from the keyboard", async ({ page }) => {
  await studio(page, "");
  await expect(page.getByRole("heading", { name: "Dina bostäder" })).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog");
  await search.getByRole("textbox").fill("provg");
  await expect(search.getByRole("link", { name: /Provgatan 9/ }).first()).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("h1")).toHaveText("Provgatan 9");
});

test("a finger hides a face, and a box over half the room is refused with the reason", async ({ page }, info) => {
  const touch = !!info.project.use.hasTouch;
  await studio(page, `bild-${home}.${pictures[1]}`);
  await expect(canvas(page)).toBeVisible();
  await page.getByRole("group", { name: "Verktyg" }).getByRole("button", { name: "Dölj" }).click();
  const ground = page.locator("main [data-draws]");
  await drag(page, ground, [62, 20], [70, 32], touch);
  await expect(page.getByRole("button", { name: /Ruta 1|Ansikte/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Spara bilden" })).toBeEnabled();
  await drag(page, ground, [4, 4], [58, 96], touch);
  await expect(page.getByRole("alert").filter({ hasText: "Rutorna döljer för mycket av bostaden" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Spara bilden" })).toBeDisabled();
  await page.getByRole("button", { name: "Ångra", exact: true }).click();
  await expect(page.getByRole("button", { name: "Spara bilden" })).toBeEnabled();
  await page.getByRole("button", { name: "Spara bilden" }).click();
  await expect(page.getByText("Sparad. Originalet finns kvar.")).toBeVisible();
});

test("the server refuses and labels by itself, whatever is sent to it", async ({ page }) => {
  await studio(page, "start");
  const post = (data: object) => page.request.post(`${stage.base}/api/studio/picture`, { data });
  const big = await post({ do: "develop", of: pictures[1], recipe: { hide: [{ id: "a", kind: "face", box: [2, 2, 90, 90] }] } });
  expect(big.status()).toBe(422);
  expect((await big.json()).why).toBe("hides-home");
  const wall = { id: "w", area: [[2, 3], [50, 3], [50, 50], [2, 50]], colour: "#8FA08A" };
  const made = await post({ do: "develop", of: pictures[2], recipe: { paint: [wall] }, label: null });
  expect(made.ok()).toBe(true);
  const version = Object.values((await library(page)).versions).find((v) => v.of === pictures[2])!;
  expect(version.label?.sv).toMatch(/vägg/i);
  const ask = await post({ do: "ask", of: pictures[2], made: { tool: "possibility", area: [10, 10, 40, 40], says: { sv: "dölj fuktskadan under fönstret", en: "" } } });
  expect(ask.status()).toBe(422);
  expect((await ask.json()).why).toBe("damage");
  const other = await page.request.post(`${stage.base}/api/studio/picture`, { data: { do: "develop", of: "nobodys-picture", recipe: { light: { exposure: 10 } } } });
  expect(other.ok()).toBe(false);
});

test("a painted wall is labelled before it is saved, and the visitor is told", async ({ page }) => {
  await studio(page, `bild-${home}.${pictures[2]}`);
  await expect(canvas(page)).toBeVisible();
  await page.getByRole("group", { name: "Verktyg" }).getByRole("button", { name: "Förändra" }).click();
  const taps = page.locator("main [data-taps]").first();
  await taps.scrollIntoViewIfNeeded();
  const b = (await taps.boundingBox())!;
  for (const [x, y] of [[4, 5], [55, 5], [55, 45], [4, 45]] as const) await page.mouse.click(b.x + (b.width * x) / 100, b.y + (b.height * y) / 100);
  await page.getByRole("button", { name: "Salvia" }).click();
  await expect(page.getByText("Så här märks bilden")).toBeVisible();
  await page.getByRole("button", { name: "Före och efter" }).click();
  await expect(page.getByLabel("Så mycket av bilden före som visas")).toBeVisible();
  await page.getByRole("button", { name: "Före och efter" }).click();
  await page.getByRole("button", { name: "Spara bilden" }).click();
  await expect(page.getByText("Sparad. Originalet finns kvar.")).toBeVisible();
  expect((await layer(page)).versions?.[pictures[2]!]).toBeTruthy();
  const zip = await page.request.get(`${stage.base}/api/studio/export/${home}`);
  expect(zip.headers()["content-type"]).toBe("application/zip");
  // The pictures lie unpacked in the bundle, so what is written inside them can be read straight away.
  const inside = await zip.body();
  expect(inside.includes("DigitalSourceType"), "a machine can read that the picture is altered").toBe(true);
  expect(/vägg/i.test(inside.toString("utf8")), "and in words").toBe(true);
});

test("Adam directs the light and the order, with the keyboard too", async ({ page }) => {
  await studio(page, `regi-${home}`);
  const inside = page.frameLocator("main iframe").first();
  await expect(inside.locator("h1")).toContainText("Provgatan 9");
  expect(await inside.locator("html").evaluate((h) => h.ownerDocument.compatMode)).toBe("CSS1Compat");
  await page.getByRole("button", { name: "Skymning" }).click();
  await page.getByRole("group", { name: "Kamerans rörelse" }).or(page.locator("main")).getByRole("button", { name: "In", exact: true }).first().click();
  await page.getByRole("group", { name: "Regi" }).getByRole("button", { name: "Rummen" }).click();
  await page.getByRole("button", { name: "Flytta upp: Kök" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText(/Kök är nu nummer 2 av 3/)).toBeAttached();
  await save(page);
  const edit = await layer(page);
  expect(edit.direction).toMatchObject({ light: "dusk", opening: "in" });
  expect(edit.rooms!.map((r) => r.label)).toEqual(["Vardagsrum", "Kök", "Sovrum"]);
});

test("a claim without support is marked, and a draft from the facts is not", async ({ page }) => {
  await studio(page, `text-${home}`);
  await page.getByRole("button", { name: /^Objektstext/ }).click();
  const text = page.locator("main textarea").first();
  await text.fill("Lägenheten är på 75 kvadratmeter. Köket renoverades 2021.");
  await expect(page.getByText("Stämmer inte med uppgifterna.")).toBeVisible();
  await expect(page.getByText(/Skicket eller renoveringen står inte/)).toBeVisible();
  await page.getByRole("button", { name: "Använd utkastet" }).click();
  await expect(page.getByText("Allt som går att kontrollera har stöd.")).toBeVisible();
  await expect(text).toHaveValue(/61/);
  await page.getByRole("button", { name: /^Rubrik/ }).click();
  await page.locator("main textarea, main input[type=text], main input:not([type])").first().fill("Två rum på Provgatan");
  await save(page);
  await studio(page, `hem-${home}`);
  await expect(step(page, "Texter")).toContainText("Allt har stöd");
});

test("a film is made in the browser, carries the label and is served a piece at a time", async ({ page }) => {
  test.setTimeout(90_000);
  await studio(page, `film-${home}`);
  await expect(page.locator("main canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Gör filmen" }).first().click();
  await page.getByRole("button", { name: /^Gör den (stående|liggande) filmen/ }).click();
  await expect(page.getByText("Filmen är klar", { exact: true })).toBeVisible({ timeout: 70_000 });
  await page.getByRole("button", { name: "Visa på sidan" }).click();
  await save(page);
  const lib = await library(page);
  const film = Object.values(lib.films ?? {})[0]!;
  expect(film.said.join()).toMatch(/vägg/i);
  const part = await page.request.get(`${stage.base}/film/${film.path.split("/").pop()}`, { headers: { range: "bytes=0-99" } });
  expect(part.status()).toBe(206);
  expect((await part.body()).length).toBe(100);
});

test("the seller sees every picture as it will be shown, asks for a change and then says yes", async ({ browser }) => {
  const adam = await as(browser, "Adam");
  await studio(adam, "bjud-in");
  await adam.getByLabel("Namn").fill("Sten Säljare");
  await adam.getByLabel("E-post").fill("sten@example.se");
  await adam.getByRole("radio", { name: /^Säljare/ }).check();
  await adam.getByLabel("Vilken bostad?").selectOption({ label: "Provgatan 9" });
  await adam.getByRole("button", { name: "Skapa nyckeln" }).click();
  const link = await adam.getByText(/\/nyckel\//).first().innerText();
  const ask = async () => {
    await studio(adam, `hem-${home}.approval`);
    const box = adam.locator("#approval");
    if (!(await box.evaluate((d: HTMLDetailsElement) => d.open))) await box.locator("> summary").click();
    await box.getByRole("button", { name: /^Be Sten titta/ }).click();
    await expect(box.getByText(/Svaret har inte kommit än/)).toBeVisible();
  };
  await ask();

  const sten = await as(browser, "Sten");
  await sten.goto(link);
  await sten.getByRole("button", { name: "Öppna dörren" }).click();
  await sten.getByRole("link", { name: "Öppna din försäljning" }).last().click();
  await expect(sten.getByRole("heading", { name: "Bilderna av din bostad" })).toBeVisible();
  await expect(sten.getByRole("heading", { name: "Digitalt ändrade bilder" })).toBeVisible();
  await sten.getByRole("button", { name: "Skriv ett önskemål" }).first().click();
  await sten.getByLabel(/Vad ska ändras i bilden/).first().fill("Väggen ska vara vit.");
  await sten.keyboard.press("Escape");
  await sten.getByLabel("Skriv ditt namn för att svara").first().fill("Sten Säljare");
  await sten.getByRole("button", { name: "Skicka önskemålen" }).click();
  await expect(sten.getByText(/^Du skickade önskemål \d/)).toBeVisible();
  await studio(adam, `hem-${home}`);
  await expect(step(adam, "Säljarens ja")).toContainText("Säljaren vill ändra något");
  await studio(adam, "start");
  await expect(adam.locator("main")).toContainText("Väggen ska vara vit.");

  await ask();
  await sten.reload();
  await sten.getByLabel("Skriv ditt namn för att svara").first().fill("Sten Säljare");
  await sten.getByRole("button", { name: "Godkänn bilderna" }).click();
  await expect(sten.getByText(/^Du godkände bilderna \d/)).toBeVisible();
  await studio(adam, `hem-${home}`);
  await expect(step(adam, "Säljarens ja")).toHaveAttribute("data-state", "done");
});

test("the page is opened: a visitor sees the label and the light, and whoever has a key sees the film", async ({ page, browser }) => {
  await studio(page, `hem-${home}`);
  await page.getByLabel("Visas för alla").check();
  await page.getByLabel(/Säljaren har godkänt att/).fill("2026-12-28");
  await save(page);
  await expect(step(page, "Visa")).toHaveAttribute("data-state", "done");
  const film = Object.values((await library(page)).films ?? {})[0]!.path.split("/").pop()!;
  await page.context().clearCookies();
  expect(await status(page, "/bostader/provgatan-9")).toBe(200);
  await expect(page.locator("h1")).toContainText("Provgatan 9");
  await expect(page.locator("[data-light=dusk]").first()).toBeAttached();
  await expect(page.locator("main")).toContainText(/Digitalt ändrad bild: .*vägg/i);
  await expect(page.locator("[data-film]")).toHaveCount(0);
  // What was hidden, who asked for what and where the film lies is never told.
  const told = await page.content();
  for (const secret of [film, "Väggen ska vara vit", "sten@example.se", '"recipe"', '"vouched"']) expect(told).not.toContain(secret);

  const sten = await as(browser, "Sten");
  expect(await status(sten, "/bostader/provgatan-9")).toBe(200);
  await sten.locator("[data-film]").first().click();
  await expect.poll(() => sten.locator("dialog video").evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThan(1);
  await expect(sten.getByRole("dialog").getByText(/vägg/i).first()).toBeVisible();
  await sten.getByRole("dialog").getByRole("button", { name: "Stäng" }).click();
  await expect(sten.locator("dialog video")).toHaveCount(0);
});

const PLACES = (id: string, picture: string) => [`hem-${id}`, `bild-${id}.${picture}`, `serie-${id}`, `regi-${id}`, `text-${id}`, `film-${id}`, `inlagg-${id}`, ""];
for (const [i, [name, look, prefix]] of ([["home", "light", ""], ["picture", "dark", ""], ["series", "light", "/en"], ["direction", "dark", "/en"], ["texts", "light", ""], ["film", "dark", "/en"], ["posts", "dark", ""], ["the first page", "light", "/en"]] as const).entries())
  test(`the workshop for ${name} is whole and accessible`, async ({ page }) => {
    await page.addInitScript((l) => localStorage.setItem("ljuset.appearance.v1", l), look);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await studio(page, PLACES(home, pictures[2]!)[i]!, prefix);
    await page.waitForLoadState("networkidle");
    const tools = page.locator("main [role=group]").filter({ has: page.locator("button[aria-pressed]") }).first().locator("button[aria-pressed]");
    const n = ["picture", "direction", "film"].includes(name) ? await tools.count() : 1;
    for (let k = 0; k < n; k++) {
      if (n > 1) await tools.nth(k).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `tool ${k}`).toBeLessThanOrEqual(0);
      const { violations } = await new AxeBuilder({ page }).exclude("iframe").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      expect(violations.map((v) => `tool ${k}: ${v.id}: ${v.nodes.slice(0, 3).map((x) => x.target.join(" ")).join(" | ")}`)).toEqual([]);
    }
  });
