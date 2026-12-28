import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { AREA_FACTS, AREA_KEYS } from "@ljuset/domain/areas";
import { listings, needsListings, needsMember } from "./homes";
import { asMember } from "./member";

/** The promises of stage 4, against what the portal knows today. */
test.beforeEach(needsListings);
const priced = listings.find((l) => l.price);
const reported = listings.find((l) => l.documents.some((d) => d.report?.years[0]?.debtPerOwnedArea));
const kr = (n: number) => new RegExp(`${n.toLocaleString("sv-SE").replace(/\s/g, "\\s")}\\skr`);
const box = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const part = (page: Page, name: string) => page.locator("dl > div", { has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd");
const accessible = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);

test("the calculators give the sums worked out by hand", async ({ page }) => {
  await page.goto("/kalkyler");
  if (priced) await expect(page.getByLabel("Bostad", { exact: true })).toHaveValue(priced.id);
  await page.getByLabel("Bostad", { exact: true }).selectOption({ label: "Egna siffror" });
  await box(page, "Pris").fill("4000000");
  await box(page, "Kontantinsats").fill("600000");
  await box(page, "Ränta, procent").fill("3");
  await box(page, "Avgift per månad").fill("4000");
  await box(page, "Drift per år").fill("12000");
  // 3 400 000 at 3 % is 8 500. The loan is 85 %, so 2 % a year is repaid: 5 667. With 4 000 and 1 000 it makes 19 167.
  await expect(part(page, "Ränta")).toHaveText(kr(8_500));
  await expect(part(page, "Amortering")).toHaveText(kr(5_667));
  await expect(page.getByText(kr(19_167)).first()).toBeVisible();
  // 30 % of the first 100 000 in interest and 21 % of the last 2 000 is 2 535 a month.
  await expect(page.getByText(/Efter ränteavdrag ungefär 16\s632\skr/)).toBeVisible();
  await box(page, "Kontantinsats").fill("300000");
  await expect(page.getByText(/Kontantinsatsen behöver vara minst 400\s000\skr/)).toBeVisible();

  await page.getByRole("button", { name: "När du säljer" }).click();
  await box(page, "Säljer för").fill("5000000");
  await box(page, "Mäklararvode och andra försäljningskostnader").fill("100000");
  await box(page, "Köpte för").fill("3000000");
  await box(page, "Förbättringar med kvitto").fill("200000");
  await box(page, "Kvar på lånet").fill("2000000");
  await expect(part(page, "Vinst")).toHaveText(kr(1_700_000));
  await expect(part(page, "Skatt")).toHaveText(kr(374_000));
  await expect(page.getByText(kr(2_526_000))).toBeVisible();
  // The numbers are still there tomorrow.
  await page.reload();
  await page.getByLabel("Bostad", { exact: true }).selectOption({ label: "Egna siffror" });
  await expect(box(page, "Pris")).toHaveValue(/4\s000\s000/);
});

test("what someone can afford is worked out by hand too, and names what stops them", async ({ page }) => {
  await page.goto("/kalkyler#rad");
  await expect(page.getByRole("button", { name: "Vad har du råd med?" })).toHaveAttribute("aria-pressed", "true");
  await box(page, "Pengar till kontantinsatsen").fill("400000");
  await box(page, "Ränta, procent").fill("3");
  // A tenth has to be one's own, so 400 000 reaches 4 000 000. At 3 % and 2 % a year 25 000 a month carries a loan of 6 000 000.
  await box(page, "Så mycket vill du betala i månaden").fill("25000");
  await expect(page.getByText(kr(4_000_000)).first()).toBeVisible();
  await expect(page.getByText(/Kontantinsatsen sätter gränsen. Månaden hade räckt till 6\s400\s000\skr/)).toBeVisible();
  // 10 000 a month carries 2 400 000 and no more.
  await box(page, "Så mycket vill du betala i månaden").fill("10000");
  await expect(page.getByText(kr(2_800_000)).first()).toBeVisible();
  await expect(page.getByText(/Månaden sätter gränsen. Kontantinsatsen hade räckt till 4\s000\s000\skr/)).toBeVisible();
});

test("a move counts both homes, and the sale is only written once", async ({ page }) => {
  await page.goto("/kalkyler#salja");
  await box(page, "Säljer för").fill("4000000");
  await box(page, "Köpte för").fill("3000000");
  await box(page, "Kvar på lånet").fill("2000000");
  await page.getByRole("button", { name: "Byta bostad" }).click();
  await expect(box(page, "Säljer för")).toHaveValue(/4\s000\s000/);
  await box(page, "Pris").fill("5000000");
  await box(page, "Ränta, procent").fill("3");
  // The tax on 1 000 000 is 220 000, so 1 780 000 is left and 3 220 000 is borrowed: 64.4 %, which is repaid with 1 % a year.
  await expect(part(page, "Kvar från försäljningen")).toHaveText(kr(1_780_000));
  await expect(part(page, "Nytt lån")).toHaveText(kr(3_220_000));
  await expect(part(page, "Ränta")).toHaveText(kr(8_050));
  await expect(part(page, "Amortering")).toHaveText(kr(2_683));
});

test("the guide leads through a purchase and a sale, and every rule has a source", async ({ page }) => {
  await page.goto("/sa-gar-det-till");
  const steps = page.getByRole("list", { name: "När du köper" });
  await expect(steps.locator("> li")).toHaveCount(7);
  await page.getByText("Läs mer", { exact: true }).nth(1).click();
  await expect(page.getByRole("link", { name: /Konsumenternas/ }).first()).toHaveAttribute("href", /^https:/);
  await page.getByRole("button", { name: "När du säljer" }).click();
  await expect(page.getByRole("list", { name: "När du säljer" }).locator("> li")).toHaveCount(6);
  await page.getByRole("link", { name: "Räkna på försäljningen" }).click();
  await expect(page).toHaveURL(/kalkyler#salja$/);
  await expect(box(page, "Säljer för")).toBeVisible();
});

test("up to four homes are counted alike and measured from the client's own places", async ({ page }) => {
  const two = [...listings].sort((a, b) => Number(a.operatingCost !== undefined) - Number(b.operatingCost !== undefined)).slice(0, 2);
  await page.addInitScript((ids) => localStorage.getItem("ljuset.saved.v1") ?? localStorage.setItem("ljuset.saved.v1", JSON.stringify(ids)), two.map((h) => h.id));
  await page.goto("/sparade");
  await expect(page.locator("thead a")).toHaveCount(2);
  const row = (name: RegExp) => page.locator("tbody tr", { has: page.locator("th", { hasText: name }) });
  for (const h of two) await page.getByRole("textbox", { name: `Pris att räkna på för ${h.address}` }).fill("3000000");
  await expect(row(/^Per månad/).locator("strong")).toHaveCount(2);
  const missing = two.filter((h) => h.operatingCost === undefined).length;
  await expect(row(/^Per månad/).getByText("Driftkostnaden saknas i annonsen")).toHaveCount(missing);
  const place = page.getByRole("combobox", { name: "Plats", exact: true });
  await place.fill("Atlantis");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(page.getByText("Platsen finns inte i listan")).toBeVisible();
  await place.fill("täby centrum");
  await page.getByRole("button", { name: "Lägg till" }).click();
  await expect(row(/^Till Täby centrum$/).locator("td").first()).toHaveText(/\d\s(km|m)$/);
  await expect(page.getByText("Avstånden är fågelvägen")).toBeVisible();
  await page.reload();
  await expect(row(/^Till Täby centrum$/)).toHaveCount(1);
});

test("the areas stand in no ranking, each figure with its year and source", async ({ page }) => {
  await page.goto("/omraden");
  const names = (await page.locator("table thead th").allInnerTexts()).slice(1);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "sv")));
  for (const row of await page.locator("table tbody th").allInnerTexts()) expect(row).toMatch(/Avser 20\d\d/);
  await expect(page.getByRole("link", { name: "SCB" }).first()).toHaveAttribute("href", /^https:\/\/www\.(scb|statistikdatabasen\.scb)\.se/);
  for (const key of AREA_KEYS.slice(0, 2)) {
    await page.goto(`/omraden/${key}`);
    const people = AREA_FACTS[key].metrics.find((m) => m.key === "population")!;
    await expect(page.getByText(new RegExp(people.value.toLocaleString("sv-SE").replace(/\s/g, "\\s"))).first()).toBeVisible();
    await expect(page.getByText("Siffran säger lite om hur tryggt det är")).toBeVisible();
  }
});

test("the association check says what the annual report says", async ({ page }) => {
  test.skip(!reported);
  needsMember();
  await asMember(page);
  await page.goto(`/bostader/${reported!.slug}`);
  const newest = reported!.documents.flatMap((d) => d.report ?? []).sort((a, b) => b.year - a.year)[0]!;
  const check = page.locator("section, div", { has: page.locator("#foreningskollen-rubrik") }).last();
  await expect(check).toContainText(`årsredovisningen för ${newest.year}`);
  await expect(check).toContainText(kr(newest.years[0]!.debtPerOwnedArea!));
  await expect(check.getByRole("heading", { name: "Fråga styrelsen" })).toBeVisible();
});

test("a visitor signs in to ask, and cannot get round it", async ({ page, request }) => {
  await page.goto("/fraga");
  await expect(page.getByRole("main").getByRole("link", { name: "Logga in" })).toBeVisible();
  await expect(page.locator("textarea")).toHaveCount(0);
  expect((await request.post("/api/ask", { data: { talkId: "aaaaaaaaaaaaaaaa", question: "Hej", locale: "sv" } })).status()).toBe(401);
});

test("a question is answered with its source, and the talk is the client's own", async ({ page }) => {
  test.skip(!priced);
  needsMember();
  await asMember(page);
  await page.goto("/fraga");
  const main = page.getByRole("main");
  const pen = page.getByRole("textbox", { name: "Din fråga" });
  const ask = async (question: string) => {
    const before = await main.locator("article").count();
    await pen.fill(question);
    await pen.press("Enter");
    await expect(main.locator("article")).toHaveCount(before + 1);
    return main.locator("article").last();
  };
  await expect(main).toContainText("det är inte Adam");
  const cost = await ask(`Vad kostar ${priced!.address} i månaden?`);
  await expect(cost).toContainText(/Ungefär \d+\s\d{3}\skr i månaden före ränteavdrag/);
  await expect(cost.getByRole("link", { name: "Uträknat i portalen efter gällande regler" })).toHaveAttribute("href", /^https:/);
  await expect(cost.getByText(/kontrollerad \d+ \p{L}+ 20\d\d/u).first()).toBeVisible();
  const lowest = await ask("Vad är säljarens lägsta pris?");
  await expect(lowest).toContainText("inget jag skulle lämna ut");
  const lost = await ask("Vad är meningen med livet?");
  await expect(lost).toContainText("jag gissar inte");
  await lost.getByRole("button", { name: "Skicka frågan till Adam" }).click();
  await expect(lost.getByText("Adam har fått frågan.")).toBeVisible();
  for (const look of ["Byt till ljust läge", "Byt till mörkt läge"]) {
    await page.getByRole("button", { name: look }).click({ timeout: 1_000 }).catch(() => {});
    await page.waitForTimeout(400);
    await accessible(page);
  }

  await expect(main).toContainText("Adam ser det först när du skickar det till honom");
  await page.reload();
  await page.getByRole("button", { name: new RegExp(`^Fortsätt.*${priced!.address}`) }).first().click();
  await expect(main.locator("article")).toHaveCount(3);
  await page.getByRole("button", { name: "Skicka samtalet till Adam" }).click();
  await expect(main).toContainText(/Adam fick samtalet \d+/);
  await page.getByRole("button", { name: "Radera samtalet" }).click();
  await page.getByRole("button", { name: "Radera", exact: true }).click();
  await expect(main.locator("article")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: new RegExp(`^Fortsätt.*${priced!.address}`) })).toHaveCount(0);
});

test("what is asked in a home is answered about that home", async ({ page }) => {
  needsMember();
  await asMember(page);
  const home = listings.at(-1)!;
  await page.goto(`/bostader/${home.slug}`);
  await page.locator("#fraga").getByLabel("Din fråga").fill("Vilken våning ligger den på?");
  await page.locator("#fraga").getByRole("button", { name: "Fråga", exact: true }).click();
  await expect(page).toHaveURL(/\/fraga$/);
  await expect(page.getByLabel("Gäller")).toHaveValue(home.id);
  await expect(page.locator("article").first()).toContainText(home.floor ? `${home.floor}` : home.address);
  await expect(page.locator("article").first().getByRole("link", { name: `Annonsen för ${home.address}` })).toBeVisible();
});

test("an answer is in view when it comes, also without motion", async ({ page }) => {
  needsMember();
  await asMember(page);
  for (const motion of ["reduce", "no-preference"] as const) {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto("/fraga");
    const pen = page.getByRole("textbox", { name: "Din fråga" });
    for (const [n, question] of ["Hur stor kontantinsats behöver jag?", "Hur mycket måste man amortera?", "Vad är en oäkta förening?"].entries()) {
      await pen.fill(question);
      await pen.press("Enter");
      const answer = page.getByRole("main").locator("article").nth(n);
      await expect(answer).toBeVisible();
      await page.waitForTimeout(900);
      const top = (await answer.boundingBox())!.y;
      expect(top, `${motion}, answer ${n + 1}`).toBeGreaterThanOrEqual(-1);
      expect(top, `${motion}, answer ${n + 1}`).toBeLessThan(page.viewportSize()!.height * 0.75);
    }
  }
});
