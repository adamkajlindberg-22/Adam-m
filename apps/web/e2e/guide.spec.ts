import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { Stage } from "./stage";

/** Stage 4 from Adam's side: what the portal knows, what the AI may cost, and who hears of a home that fits. Made-up people and homes only. */
test.describe.configure({ mode: "serial" });
test.skip(!process.env.TEST_DATABASE_URL, "Set TEST_DATABASE_URL to run the whole chain.");

const stage = new Stage();
test.beforeAll(async ({}, info) => {
  info.setTimeout(60_000);
  // There is a key, so the switches can be tried. No question is sent with it.
  await stage.open(3310 + Number(process.env.PORT_OFFSET ?? 0) + info.parallelIndex, { CONCIERGE_API_KEY: "only-for-the-tests" });
  stage.agency.put("OBJ1", { StreetAddress: "ALVÄGEN 1", slug: { current: "alvagen-1-al-obj1" } });
  expect((await stage.read()).status).toBe("ok");
});
test.afterAll(() => stage.close());

const browsers = new Map<string, Page>();
async function as(browser: Browser, name: string): Promise<Page> {
  if (!browsers.has(name)) browsers.set(name, await (await browser.newContext()).newPage());
  return browsers.get(name)!;
}
async function adam(browser: Browser, view: string) {
  const page = await as(browser, "Adam");
  await stage.asAdam(page.context());
  await page.goto("about:blank");
  await page.goto(`${stage.base}/studio#${view}`);
  await expect(page.locator("main h1")).toBeVisible();
  return page;
}
const section = async (page: Page, name: string) => {
  const box = page.locator("details", { has: page.getByRole("heading", { name, exact: true, level: 2 }) });
  if (!(await box.evaluate((d: HTMLDetailsElement) => d.open))) await box.locator("summary").first().click();
  return box;
};
const saved = (page: Page) => expect(page.getByRole("status").filter({ hasText: /^Sparat$/ })).toBeVisible();
const accessible = async (page: Page) => {
  // A button that lands under the pointer fades to its other colours. Those are what counts, not the way there.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
};
const ask = async (page: Page, question: string) => {
  const all = page.locator("main article");
  const before = await all.count();
  await page.getByRole("textbox", { name: "Din fråga" }).fill(question);
  await page.getByRole("textbox", { name: "Din fråga" }).press("Enter");
  await expect(all).toHaveCount(before + 1);
  return all.last();
};

test("a rate that Adam changes is what the calculators use, without new code", async ({ browser }) => {
  const studio = await adam(browser, "kunskap");
  const rates = await section(studio, "Räntor och regler");
  await rates.getByRole("button", { name: /^Ändra ?: Bolånetak vid köp$/ }).click();
  await rates.getByRole("button", { name: "Spara", exact: true }).click();
  await expect(rates.getByText("Skriv en siffra.")).toBeVisible();
  await rates.getByLabel("Procent").fill("85");
  await rates.getByLabel("Adress till källan").fill("https://example.com/regel");
  await rates.getByRole("button", { name: "Spara", exact: true }).click();
  await saved(studio);
  const visitor = await as(browser, "Någon");
  const least = async (sum: RegExp) => {
    await visitor.goto(`${stage.base}/kalkyler`);
    await visitor.getByLabel("Bostad", { exact: true }).selectOption({ label: "Egna siffror" });
    await visitor.getByRole("textbox", { name: "Pris", exact: true }).fill("1000000");
    await visitor.getByRole("textbox", { name: "Kontantinsats" }).fill("50000");
    await expect(visitor.getByText(sum)).toBeVisible();
  };
  await least(/Bolånetaket är 85\s%.*minst 150\s000\skr/);
  await rates.getByRole("button", { name: /^Ta bort din siffra ?: Bolånetak vid köp$/ }).click();
  await saved(studio);
  await expect(rates.getByRole("button", { name: /^Ta bort din siffra/ })).toHaveCount(0);
  await least(/Bolånetaket är 90\s%.*minst 100\s000\skr/);
});

test("Adam's words about an area stand on its page, in both languages", async ({ browser }) => {
  const studio = await adam(browser, "kunskap");
  const areas = await section(studio, "Områden");
  await areas.getByLabel("Täby", { exact: true }).fill("Här spelade jag tennis som liten.");
  await areas.getByLabel("Täby, på engelska").fill("I played tennis here as a child.");
  await areas.getByRole("button", { name: "Spara", exact: true }).click();
  await saved(studio);
  const visitor = await as(browser, "Någon");
  await visitor.goto(`${stage.base}/omraden/taby`);
  await expect(visitor.getByText("Här spelade jag tennis som liten.")).toBeVisible();
  await visitor.goto(`${stage.base}/en/omraden/taby`);
  await expect(visitor.getByText("I played tennis here as a child.")).toBeVisible();
});

test("a client asks, and gets the answer that Adam has written", async ({ browser }) => {
  const studio = await adam(browser, "bjud-in");
  await studio.getByLabel("Namn").fill("Anna Exempel");
  await studio.getByLabel("E-post").fill("anna@example.se");
  await studio.getByRole("button", { name: "Skapa nyckeln" }).click();
  const anna = await as(browser, "Anna");
  await anna.goto(await studio.getByText(/\/nyckel\//).first().innerText());
  await anna.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(anna.locator("h1")).toHaveText("Annas rum");
  await anna.goto(`${stage.base}/fraga`);
  await expect(await ask(anna, "Hur lång tid tar en värdering hemma hos mig?")).toContainText("jag gissar inte");

  await adam(browser, "kunskap");
  const answers = await section(studio, "Svar");
  await answers.getByRole("button", { name: "Nytt svar" }).click();
  await answers.getByRole("textbox", { name: "Rubrik", exact: true }).fill("Så går en värdering till");
  await answers.getByRole("textbox", { name: "Så frågar folk, en fråga per rad" }).fill("Hur lång tid tar en värdering?\nHur går en värdering till?");
  await answers.getByRole("textbox", { name: "Svar", exact: true }).fill("Räkna med en dryg timme hemma hos dig.");
  await answers.getByRole("button", { name: "Spara", exact: true }).click();
  await saved(studio);
  await anna.reload();
  await expect(await ask(anna, "Hur lång tid tar en värdering hemma hos mig?")).toContainText("Räkna med en dryg timme hemma hos dig.");
});

test("no AI answers before Adam has set a budget and the client has said yes", async ({ browser }) => {
  const anna = await as(browser, "Anna");
  const title = anna.getByRole("heading", { name: "Får en AI läsa din fråga?" });
  await anna.goto(`${stage.base}/fraga`);
  await expect(anna.getByText("Ingen AI skriver svaren just nu")).toBeVisible();
  await expect(title).toHaveCount(0);

  const studio = await adam(browser, "regler");
  await studio.getByLabel("Högst per månad, kronor").fill("200");
  await studio.getByRole("button", { name: "Spara reglerna" }).click();
  await saved(studio);

  await anna.reload();
  await expect(title).toBeVisible();
  await expect(anna.getByText("behandlas utanför EU och sparas där i upp till 30 dagar")).toBeVisible();
  await accessible(anna);
  await anna.getByRole("button", { name: "Nej, svara med källornas ord" }).click();
  await expect(await ask(anna, "Vad betyder oäkta förening?")).toContainText("Källornas egna ord");
  await anna.reload();
  await anna.getByRole("button", { name: "Ja, låt AI svara" }).click();
  await expect(title).toHaveCount(0);
  await expect(anna.getByText("Här svarar portalens AI, inte Adam.")).toBeVisible();

  // The yes is hers to take back.
  await anna.goto(`${stage.base}/konto`);
  const yes = anna.getByRole("checkbox", { name: "AI får läsa mina frågor" });
  await expect(yes).toBeChecked();
  await yes.click();
  await expect(yes).not.toBeChecked();
  await anna.goto(`${stage.base}/fraga`);
  await expect(title).toBeVisible();
});

test("Adam sees a talk only after the client has sent it", async ({ browser }) => {
  const studio = await adam(browser, "start");
  expect(JSON.stringify(await stage.circle(studio))).not.toContain("oäkta");
  const anna = await as(browser, "Anna");
  await anna.getByRole("button", { name: "Nej, svara med källornas ord" }).click();
  await anna.getByRole("button", { name: /^Fortsätt.*oäkta/ }).click();
  await anna.getByRole("button", { name: "Skicka samtalet till Adam" }).click();
  await expect(anna.getByText(/Adam fick samtalet/)).toBeVisible();
  await adam(browser, "start");
  await expect(studio.getByRole("heading", { name: "Anna Exempel frågar" })).toBeVisible();
  const id = (await stage.circle(studio)).people.find((p) => p.name === "Anna Exempel")!.id;
  await adam(browser, `kund-${id}`);
  await expect(studio.getByText("Vad betyder oäkta förening?").first()).toBeVisible();
  await accessible(studio);
});

test("a client who is looking hears of a home that fits, and only of that", async ({ browser }) => {
  const anna = await as(browser, "Anna");
  await anna.goto(`${stage.base}/mitt-rum`);
  const wish = anna.locator("#bevakning");
  for (const rooms of ["2", "9"]) {
    await wish.getByRole("button", { name: "Ny bevakning" }).click();
    await wish.getByLabel("Minst antal rum").fill(rooms);
    await wish.getByRole("button", { name: "Spara bevakningen" }).click();
    await expect(wish.locator("p", { hasText: `minst ${rooms} rum` })).toBeVisible();
  }
  await accessible(anna);
  stage.agency.put("OBJ2", { StreetAddress: "BJÖRKVÄGEN 2", slug: { current: "bjorkvagen-2-al-obj2" } });
  expect((await stage.read()).status).toBe("ok");
  const studio = await adam(browser, "utskick");
  const told = (await stage.circle(studio)).messages.filter((m) => m.kind === "match");
  expect(told).toHaveLength(1);
  await expect(studio.getByText("Bostad som passar").first()).toBeVisible();
  await anna.reload();
  await expect(wish.getByRole("link", { name: "Björkvägen 2" })).toHaveCount(1);
  await expect(wish.getByText("Ingen bostad passar just nu.")).toHaveCount(1);
  await wish.getByRole("button", { name: /^Ta bort.*minst 9 rum/ }).click();
  await expect(wish.locator("p", { hasText: "minst 9 rum" })).toHaveCount(0);
});

test("the knowledge page is whole and accessible, in both lights and languages", async ({ browser }) => {
  const studio = await adam(browser, "kunskap");
  for (const [path, look] of [["/studio", "light"], ["/en/studio", "dark"]] as const) {
    await studio.evaluate((l) => localStorage.setItem("ljuset.appearance.v1", l), look);
    await studio.goto("about:blank");
    await studio.goto(`${stage.base}${path}#kunskap`);
    await expect(studio.locator("main h1")).toBeVisible();
    for (const d of await studio.locator("main details > summary:has(h2)").all()) await d.click();
    expect(await studio.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await accessible(studio);
  }
});
