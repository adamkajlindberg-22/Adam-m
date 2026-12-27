import { expect, test } from "@playwright/test";
import { listings, needsListings } from "./homes";

test.beforeEach(needsListings);
const priced = listings.find((l) => l.price);
const planned = listings.find((l) => l.media.some((m) => m.kind === "floorplan"));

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

test("the calculator follows the rules in force", async ({ page }) => {
  test.skip(!priced);
  await page.goto(`/bostader/${priced!.slug}`);
  const down = page.getByRole("textbox", { name: "Kontantinsats" });
  const price = page.getByRole("textbox", { name: "Pris" });
  await price.fill("3000000");
  await down.fill("300000");
  // 2 700 000 at 3 % is 6 750 a month, and 2 % amortisation is 4 500.
  const part = (name: string) => page.locator("dl > div", { has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) }).locator("dd");
  await expect(part("Ränta")).toHaveText(/6\s750\skr/);
  await expect(part("Amortering")).toHaveText(/4\s500\skr/);
  await down.fill("200000");
  await expect(page.getByText("Bolånetaket är 90 procent")).toBeVisible();
  await down.fill("1500000");
  await expect(part("Amortering")).toHaveText(/^0\skr/);
});

test("a tap in the floor plan leads to the room", async ({ page }, info) => {
  test.skip(!planned);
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
  await page.getByRole("button", { name: `Ta bort ${listings[0]!.address}` }).click();
  await page.reload();
  await expect(page.locator("thead a")).toHaveCount(1);
});

test("a form explains what is wrong and never claims to have sent anything", async ({ page }) => {
  await page.goto("/#nyckeln");
  const send = page.getByRole("button", { name: "Begär tillträde", exact: true });
  await send.click();
  await expect(page.getByLabel("Namn")).toBeFocused();
  await expect(page.getByText("Skriv ditt namn.")).toBeVisible();
  await page.getByLabel("Namn").fill("Test Testsson");
  await page.getByLabel("E-post eller telefon").fill("070-000 00 00");
  await send.click();
  await expect(page.getByText("inget har skickats eller sparats")).toBeVisible();
});

test("the valuation button opens the valuation part of the form", async ({ page }, info) => {
  await page.goto("/bostader");
  if (info.project.name.endsWith("phone")) await page.getByRole("button", { name: "Meny" }).click();
  await page.getByRole("link", { name: "Boka värdering" }).first().click();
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
