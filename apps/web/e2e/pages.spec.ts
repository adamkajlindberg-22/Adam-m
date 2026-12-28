import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { listings, needsListings, needsMember, short, visits } from "./homes";
import { asMember } from "./member";

for (const { path, look, member } of visits) {
  test(`${path} is whole and accessible in ${look}${member ? " for a client" : ""}`, async ({ page }) => {
    if (member) {
      needsMember();
      await asMember(page);
    }
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("console", (m) => m.type() === "error" && !m.text().includes("404") && problems.push(m.text()));
    page.on("response", (r) => r.status() >= 400 && !new URL(r.url()).pathname.endsWith("/finns-inte") && problems.push(`${r.status()} ${r.url()}`));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript((l) => localStorage.setItem("ljuset.appearance.v1", l), look);
    await page.goto(path);
    await expect(page.locator("html")).toHaveAttribute("data-light", look === "dark" ? "night" : "day");
    await expect(page.locator("html")).toHaveAttribute("lang", path.startsWith("/en") ? "en" : "sv");
    await expect(page.locator("h1")).toHaveCount(1);
    await page.waitForLoadState("networkidle");

    const tooWide = () => {
      const w = document.documentElement.clientWidth;
      const scrolled = (el: Element | null): boolean => !!el && el !== document.body && (/(auto|scroll|clip|hidden)/.test(getComputedStyle(el).overflowX) || scrolled(el.parentElement));
      return [...document.body.querySelectorAll("*")]
        .filter((el) => el.getBoundingClientRect().right > w + 1 && !scrolled(el.parentElement) && !el.closest(".sr"))
        .slice(0, 3)
        .map((el) => `${el.tagName}.${el.className} ${Math.round(el.getBoundingClientRect().right)}`);
    };
    expect(await page.evaluate(tooWide), "nothing reaches outside the screen").toEqual([]);
    const folded = await page.evaluateHandle(() => [...document.querySelectorAll<HTMLDetailsElement>("main details:not([open])")]);
    await folded.evaluate((all) => all.forEach((d) => (d.open = true)));
    expect(await page.evaluate(tooWide), "not when everything is unfolded either").toEqual([]);
    await folded.evaluate((all) => all.forEach((d) => (d.open = false)));

    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test("every listing has a card that leads to its own page", async ({ page }) => {
  needsListings();
  await page.goto("/bostader");
  await expect(page.locator("article")).toHaveCount(listings.length);
  for (const l of listings) {
    const card = page.locator("article", { has: page.getByRole("link", { name: l.address, exact: true }) });
    await expect(card).toHaveCount(1);
    if (l.price) await expect(card).toContainText(l.price.toLocaleString("sv-SE").replace(/\s/g, "\u00a0"));
    const picture = card.locator("img").first();
    await picture.scrollIntoViewIfNeeded();
    await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  }
});

test("an object page tells a client what the source tells, and leaves out the rest", async ({ page }) => {
  needsMember();
  await asMember(page);
  for (const l of listings) {
    await page.goto(`/bostader/${l.slug}`);
    const main = page.locator("main");
    await expect(page.locator("h1")).toHaveText(l.address);
    await expect(main).toContainText(l.monthlyFee!.toLocaleString("sv-SE").replace(/\s/g, "\u00a0"));
    for (const d of l.documents) await expect(page.getByRole("link", { name: d.name, exact: true })).toHaveAttribute("href", new RegExp(`/dokument/${d.id}/`));
    for (const p of l.description) await expect(main).toContainText(p.split("\n")[0]!);
    if (!l.price) await expect(page.locator("dt", { hasText: /^Pris$/ })).toHaveCount(0);
    await expect(main).not.toContainText(/undefined|NaN|null|\[object/);
  }
});

test("a visitor is shown the short version, with the price, the fee and the way to the whole advertisement", async ({ page, request }) => {
  needsListings();
  for (const [i, l] of short.entries()) {
    const whole = listings[i]!;
    await page.goto(`/bostader/${l.slug}`);
    const main = page.locator("main");
    await expect(main).toContainText(l.monthlyFee!.toLocaleString("sv-SE").replace(/\s/g, "\u00a0"));
    if (l.price) await expect(main).toContainText(l.price.toLocaleString("sv-SE").replace(/\s/g, "\u00a0"));
    if (l.energyClass) await expect(main).toContainText(l.energyClass);
    await expect(page.getByRole("heading", { name: "Dörren står på glänt" })).toBeVisible();
    await expect(page.locator(`main a[href="${l.sourceUrl}"]`).first()).toBeAttached();
    const sent = await page.content();
    for (const d of whole.documents.filter((x) => x.access !== "public")) {
      expect(sent).not.toContain(d.id);
      expect((await request.get(`/dokument/${d.id}`)).status(), "a locked document stays locked").not.toBe(200);
    }
    const rest = whole.description[1]?.split("\n")[0];
    if (rest) await expect(main).not.toContainText(rest);
  }
});

test("search engines are kept out", async ({ page, request }) => {
  const res = await page.goto("/");
  expect(res!.headers()["x-robots-tag"]).toContain("noindex");
  expect(await (await request.get("/robots.txt")).text()).toContain("Disallow: /");
});
