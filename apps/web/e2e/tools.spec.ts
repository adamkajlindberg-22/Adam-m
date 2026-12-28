import { expect, test } from "@playwright/test";
import { listings, needsListings, needsMember } from "./homes";
import { asMember } from "./member";

test.beforeEach(needsListings);
const priced = listings.find((l) => l.price);
const planned = listings.find((l) => l.plan);

test("the light follows the clock in Stockholm and the visitor's hand", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2026-12-27T20:00:00Z"));
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-light", "night");
  const sun = page.getByRole("slider", { name: "Dra solen genom dygnet" });
  await expect(sun).toHaveAttribute("aria-valuetext", "21.00, natt");
  await sun.fill("720");
  await expect(root).toHaveAttribute("data-light", "day");
  await page.getByRole("button", { name: "Tillbaka till nu" }).click();
  await expect(root).toHaveAttribute("data-light", "night");
});

test("light and dark stay as the visitor left them, until the sun is asked back", async ({ page }) => {
  await page.clock.setSystemTime(new Date("2026-12-27T20:00:00Z"));
  await page.goto("/bostader");
  const root = page.locator("html");
  await page.getByRole("button", { name: "Byt till ljust läge" }).click();
  await expect(root).toHaveAttribute("data-light", "day");
  await page.reload();
  await expect(root).toHaveAttribute("data-light", "day");
  await page.goto("/");
  // The choice lands with the first frame of the transition, so the result is awaited rather than the click.
  const daylight = page.getByRole("contentinfo").getByRole("radio", { name: "Som dagsljuset" });
  await daylight.click();
  await expect(daylight).toBeChecked();
  await expect(root).toHaveAttribute("data-light", "night");
});

test("the language button opens the same page in the other language, in the same light and place", async ({ page }) => {
  const home = listings[0]!;
  await page.addInitScript(() => localStorage.setItem("ljuset.appearance.v1", "dark"));
  await page.goto(`/bostader/${home.slug}`);
  await page.getByRole("link", { name: /in English$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/en/bostader/${home.slug}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("data-light", "night");
  await expect(page.locator("h1")).toHaveText(home.address);
  await expect(page.getByText("translated from Swedish")).toBeVisible();
  await page.getByRole("link", { name: /på svenska$/ }).click();
  await expect(page).toHaveURL(new RegExp(`[^n]/bostader/${home.slug}$`));
  await expect(page.locator("html")).toHaveAttribute("lang", "sv");
});

test("the film walks through the rooms, obeys the client, and ends at the viewing", async ({ page }) => {
  needsMember();
  await asMember(page);
  await page.goto(`/bostader/${listings[0]!.slug}`);
  const play = page.getByRole("button", { name: "Se bostaden som film" });
  await play.click();
  const film = page.getByRole("dialog", { name: /film/i });
  await expect(film.getByRole("paragraph").first()).toHaveText(listings[0]!.address);
  await film.getByRole("button", { name: "Pausa" }).click();
  await expect(film.getByRole("button", { name: "Fortsätt" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(film.getByRole("paragraph").first()).not.toHaveText(listings[0]!.address);
  await page.keyboard.press("Escape");
  await expect(film).toBeHidden();
  await expect(play).toBeFocused();
  await play.click();
  const end = film.getByRole("link", { name: "Till visningen" });
  for (let i = 0; i < 40 && !(await end.isVisible()); i++) await page.keyboard.press("ArrowRight");
  await end.click();
  await expect(film).toBeHidden();
  await expect(page.locator("#visning")).toBeInViewport();
});

test("the calculator follows the rules in force", async ({ page }) => {
  test.skip(!priced);
  await page.goto(`/bostader/${priced!.slug}`);
  const down = page.getByRole("textbox", { name: "Kontantinsats" });
  const price = page.getByRole("textbox", { name: "Pris" });
  await price.fill("3000000");
  await down.fill("300000");
  await page.getByRole("textbox", { name: "Ränta, procent" }).fill("3");
  // 2 700 000 at 3 % is 6 750 a month, and 2 % amortisation is 4 500.
  const part = (name: string) => page.locator("dl > div", { has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd");
  await expect(part("Ränta")).toHaveText(/6\s750\skr/);
  await expect(part("Amortering")).toHaveText(/4\s500\skr/);
  await down.fill("200000");
  await expect(page.getByText(/Bolånetaket är 90\s%/)).toBeVisible();
  await down.fill("1500000");
  await expect(part("Amortering")).toHaveText(/^0\skr/);
});

test("a tap in the floor plan leads to the room", async ({ page }, info) => {
  test.skip(!planned);
  needsMember();
  await asMember(page);
  await page.goto(`/bostader/${planned!.slug}`);
  if (info.project.name !== "desktop") await page.getByRole("button", { name: "Visa planritningen" }).click();
  await page.getByRole("button", { name: "Gå till Kök" }).first().click();
  await expect(page.getByRole("region", { name: "Kök" }).first()).toBeFocused();
  await expect(page.getByRole("heading", { name: "Kök", exact: true }).first()).toBeInViewport();
});

test("pictures open large, turn with the arrow keys, and give the focus back", async ({ page }) => {
  await page.goto(`/bostader/${listings[0]!.slug}`);
  const first = page.getByRole("button", { name: /^Förstora/ }).first();
  await first.click();
  const viewer = page.getByRole("dialog");
  await expect(viewer).toContainText(/^1 av/);
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toContainText(/^2 av/);
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(first).toBeFocused();
});

test("saved homes can be compared, also after a reload", async ({ page }) => {
  await page.goto("/bostader");
  for (const l of listings.slice(0, 2)) await page.getByRole("button", { name: `Spara ${l.address}` }).click();
  await page.goto("/sparade");
  await expect(page.locator("thead a")).toHaveCount(2);
  const note = page.getByRole("textbox", { name: `Dina anteckningar om ${listings[1]!.address}` });
  await note.fill("Mät väggen i vardagsrummet");
  await page.getByRole("button", { name: `Ta bort ${listings[0]!.address}` }).click();
  await page.reload();
  await expect(page.locator("thead a")).toHaveCount(1);
  await expect(note).toHaveValue("Mät väggen i vardagsrummet");
});

test("a form explains what is wrong before anything is sent", async ({ page }) => {
  await page.goto("/#nyckeln");
  const send = page.getByRole("button", { name: "Begär tillträde", exact: true });
  await send.click();
  await expect(page.getByLabel("Namn")).toBeFocused();
  await expect(page.getByText("Skriv ditt namn.")).toBeVisible();
  await page.getByLabel("Namn").fill("Test Testsson");
  await page.getByLabel("E-post eller telefon").fill("070");
  await send.click();
  await expect(page.getByLabel("E-post eller telefon")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Skriv ditt namn.")).toHaveCount(0);
});

test("the valuation button opens the valuation part of the form", async ({ page }, info) => {
  await page.goto("/bostader");
  if (info.project.name.endsWith("phone")) await page.getByRole("button", { name: "Meny" }).click();
  const go = page.getByRole("link", { name: "Boka värdering" });
  await go.first().click();
  await expect(page.getByRole("radio", { name: "Boka värdering" })).toBeChecked();
  await page.goto("/bostader");
  await page.getByRole("contentinfo").getByRole("link", { name: "Boka värdering" }).click();
  await expect(page.getByRole("radio", { name: "Boka värdering" })).toBeChecked();
  await expect(page.getByRole("link", { name: "Välj en tid i Adams kalender" })).toBeInViewport({ timeout: 10_000 });
});

test("the list can be filtered and shown on a map", async ({ page }) => {
  await page.goto("/bostader");
  await page.getByRole("button", { name: /^Snart till salu/ }).click();
  await expect(page.locator("article")).toHaveCount(listings.filter((l) => l.status === "coming").length);
  await page.getByRole("button", { name: "Karta", exact: true }).click();
  const pin = page.locator(".maplibregl-marker").first();
  await expect(page.locator('[data-state="ready"]')).toBeVisible({ timeout: 20_000 });
  await pin.dispatchEvent("click");
  await expect(page.locator("article")).toHaveCount(1);
});

test("the keyboard reaches everything on the way in", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Hoppa till innehållet" })).toBeInViewport();
  const seen: string[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      if (el === document.body) return null;
      const box = el.getBoundingClientRect();
      const words = (el.getAttribute("aria-label") ?? el.innerText ?? el.id).trim();
      let shown = true;
      for (let n: HTMLElement | null = el; n; n = n.parentElement) if (getComputedStyle(n).visibility === "hidden" || (Number(getComputedStyle(n).opacity) === 0 && el.id !== "solen" && (el as HTMLInputElement).type !== "radio")) shown = false;
      return { words, shown: shown && box.width > 0 && box.bottom > 0 && box.top < innerHeight };
    });
    if (!at) break;
    expect(at.shown, `${at.words} can be seen when it has the focus`).toBe(true);
    seen.push(at.words);
  }
  for (const l of listings) expect(seen).toContain(l.address);
  expect(seen).toContain("Begär tillträde");
});

test("Adam's areas are chosen in the list and lifted out on the map", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/adam");
  const areas = page.getByRole("region", { name: "Här arbetar Adam" });
  await areas.scrollIntoViewIfNeeded();
  await expect(areas.getByRole("listitem").getByRole("button", { pressed: false })).toHaveCount(5);
  for (const place of ["Täby", "Vaxholm"]) {
    const here = listings.filter((l) => l.municipality === place).length;
    if (here) await expect(areas.getByRole("listitem").filter({ hasText: place })).toContainText(here === 1 ? "1 bostad" : `${here} bostäder`);
  }
  const vaxholm = areas.getByRole("button", { name: "Vaxholm" });
  await vaxholm.click();
  await expect(vaxholm).toHaveAttribute("aria-pressed", "true");
  await expect(areas.locator('[data-id="vaxholm"]')).toHaveAttribute("data-active", "true", { timeout: 20_000 });
  await vaxholm.click();
  await expect(vaxholm).toHaveAttribute("aria-pressed", "false");
});
