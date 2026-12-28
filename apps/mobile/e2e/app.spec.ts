import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DEMO_CODES } from "../src/gateway/demo-codes";

const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
});
test.afterEach(() => expect(errors).toEqual([]));

/** Opens a page in the app. A link into it stands after the #. */
const open = async (page: Page, path = "/") => {
  await page.goto(`/#${path}`);
  await expect(page.locator("#root > *").first()).toBeVisible();
};
/** Goes on to another page without starting over, as a press on a link does. */
const go = async (page: Page, path: string) => {
  await page.evaluate((to) => {
    history.pushState(null, "", to);
    dispatchEvent(new PopStateEvent("popstate", { state: null }));
  }, path);
  await page.waitForURL(`**${path}`);
};
const enter = async (page: Page) => {
  await open(page, `/nyckel/${DEMO_CODES.key}`);
  await page.getByRole("button", { name: "Öppna dörren" }).click();
  await expect(page.getByRole("heading", { name: "Kims rum" })).toBeVisible();
};
/** A page is under another as long as it is on the way back, so only what can be seen is asked for. */
const seen = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true }).first();
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true }).first();

async function check(page: Page) {
  const wide = await page.evaluate(() => {
    const out: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>("#root *")) {
      const box = e.getBoundingClientRect();
      if (!box.width || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || box.right <= innerWidth + 1) continue;
      // What can be scrolled sideways may be wider than the phone.
      const inside = (kinds: string[]) => {
        let up = e.parentElement;
        while (up && up.id !== "root" && !(kinds.includes(getComputedStyle(up).overflowX) && up.getBoundingClientRect().right <= innerWidth + 1)) up = up.parentElement;
        return up?.id === "root" ? null : up;
      };
      if (inside(["auto", "scroll"])) continue;
      const up = inside(["hidden"]);
      if (!up) out.push(`${e.tagName} ${e.textContent?.slice(0, 40)} ${Math.round(box.right)}`);
      else if (e.childElementCount === 0 && e.textContent) out.push(`cut ${e.textContent.slice(0, 40)}`);
    }
    return out.slice(0, 5);
  });
  expect.soft(wide, "nothing is wider than the phone").toEqual([]);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).disableRules(["meta-viewport"]).analyze();
  expect.soft(violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.html.slice(0, 160)} ${n.failureSummary?.split("\n")[1] ?? ""}`).join(" | ")}`)).toEqual([]);
}

const PUBLIC = ["/", "/visning", "/mitt-rum", "/fraga", "/konto", "/logga-in", "/begar-tilltrade", "/skanna", "/integritet", "/kalkyler", "/kalkyler?del=byta", "/sa-gar-det-till", "/bostader/provgatan-1", "/finns-inte"];
const MINE = ["/mitt-rum", "/visning", "/konto", "/fraga", "/bostader/provgatan-1", "/visningspass/besok", "/vardeboken", "/forsaljning", "/presentation"];
for (const [look, language] of [["Ljust", "Svenska"], ["Mörkt", "English"]] as const) {
  const choose = async (page: Page) => {
    await go(page, "/konto");
    await page.getByRole("radio", { name: look }).filter({ visible: true }).click();
    await page.getByRole("radio", { name: language }).filter({ visible: true }).click();
    await expect(page.getByRole("heading", { name: language === "English" ? "Account" : "Konto" }).filter({ visible: true }).first()).toBeVisible();
  };
  test(`every page a visitor has is readable in ${look} and ${language}`, async ({ page }) => {
    await open(page);
    await choose(page);
    for (const path of PUBLIC)
      await test.step(path, async () => {
        await go(page, path);
        await page.waitForTimeout(350);
        await check(page);
      });
  });
  test(`every page a client has is readable in ${look} and ${language}`, async ({ page }) => {
    await enter(page);
    await choose(page);
    for (const path of MINE)
      await test.step(path, async () => {
        await go(page, path);
        await page.waitForTimeout(350);
        await check(page);
        // A pass is a whole page to write on, so it keeps to the light its owner chose.
        if (path.startsWith("/visningspass")) await expect(page.getByRole("heading", { name: "Provgatan 1", level: 1 }).filter({ visible: true })).toHaveCSS("color", look === "Ljust" ? "rgb(16, 32, 28)" : "rgb(230, 236, 238)");
      });
  });
}

test("a visitor sees the short version, and what they saved comes along through the door", async ({ page }) => {
  await open(page, "/bostader/provgatan-1");
  await expect(seen(page, "Dörren står på glänt")).toBeVisible();
  await expect(page.getByText("Köket har fönster mot gården.")).toHaveCount(0);
  await page.getByRole("button", { name: /Spara/ }).filter({ visible: true }).first().click();
  await go(page, `/nyckel/${DEMO_CODES.key}`);
  await button(page, "Öppna dörren").click();
  await expect(page.getByRole("heading", { name: "Kims rum" })).toBeVisible();
  await go(page, "/bostader/provgatan-1");
  await expect(seen(page, "Köket har fönster mot gården.")).toBeAttached();
  await go(page, "/");
  await page.getByRole("radio", { name: "Sparade" }).filter({ visible: true }).click();
  await expect(page.getByRole("link", { name: /Provgatan 1/ }).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Provgatan 2/ }).filter({ visible: true })).toHaveCount(0);
});

test("a picture that has been altered says so, and the original is one press away", async ({ page }) => {
  await enter(page);
  await go(page, "/bostader/provgatan-1");
  const label = page.getByText("Möblerna är tillagda i bilden").first();
  await label.scrollIntoViewIfNeeded();
  await expect(label).toBeVisible();
  await page.getByRole("button", { name: /originalet/i }).first().click();
  await expect(page.getByText("Möblerna är tillagda i bilden").first()).toBeHidden();
});

test("the next step is always at hand, until the viewing itself is on the screen", async ({ page }) => {
  await enter(page);
  await go(page, "/bostader/provgatan-1");
  const next = button(page, "Boka visning");
  await expect(next).toHaveCount(0);
  await seen(page, "Köket har fönster mot gården.").scrollIntoViewIfNeeded();
  await expect(next).toBeVisible();
  await next.click();
  await expect(button(page, "Jag kommer")).toBeInViewport();
  await expect(next).toHaveCount(0);
});

test("the sums tell what someone can afford, and what a sale leaves", async ({ page }) => {
  await open(page, "/kalkyler?del=rad");
  const fill = (name: string, value: string) => page.getByRole("textbox", { name }).filter({ visible: true }).fill(value);
  await fill("Pengar till kontantinsatsen", "300000");
  await fill("Så mycket vill du betala i månaden", "15000");
  // A tenth of the price has to be one's own, so 300 000 reaches 3 000 000.
  await expect(seen(page, /^3\s000\s000\skr$/)).toBeVisible();
  await page.getByRole("radio", { name: "När du säljer" }).click();
  await fill("Säljer för", "3000000");
  await fill("Köpte för", "2000000");
  await expect(seen(page, /^2\s780\s000\skr$/)).toBeVisible();
  // Moving home starts from the same sale.
  await page.getByRole("radio", { name: "Byta bostad" }).click();
  await expect(page.getByRole("textbox", { name: "Säljer för" }).filter({ visible: true })).toHaveValue(/3\s000\s000/);
});

test("the guide says what a rule is, and where it stands", async ({ page }) => {
  await open(page, "/sa-gar-det-till");
  await expect(page.getByRole("heading", { name: "Så går det till" })).toBeVisible();
  await button(page, "Läs mer: Lånelöfte").click();
  await expect(seen(page, /Källa: Konsumenternas/)).toBeVisible();
  await page.getByRole("radio", { name: "När du säljer" }).click();
  await button(page, "Räkna på försäljningen").or(page.getByRole("link", { name: "Räkna på försäljningen" })).first().click();
  await expect(page.getByRole("radio", { name: "När du säljer" }).filter({ visible: true }).last()).toBeChecked();
});

test("the code in the hall checks in, and the notes are the client's own", async ({ page }) => {
  await enter(page);
  await go(page, "/skanna");
  await button(page, "Prova med en påhittad kod").click();
  await button(page, "Checka in").click();
  await page.waitForURL("**/bostader/provgatan-2");
  await button(page, "Öppna visningspasset").click();
  await page.waitForURL("**/visningspass/**");
  await expect(page.getByRole("heading", { name: "Provgatan 2" }).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole("textbox", { name: /Dina anteckningar/ }).filter({ visible: true }).fill("Tyst gata.");
  await page.getByRole("checkbox").filter({ visible: true }).first().click();
  await expect(seen(page, "1 av 8")).toBeVisible();
  await go(page, "/visning");
  await expect(seen(page, "Provgatan 2")).toBeVisible();
});

test("someone can sign up for a viewing and change their mind", async ({ page }) => {
  await enter(page);
  await go(page, "/bostader/provgatan-1?del=viewing");
  await button(page, "Jag kommer").click();
  await go(page, "/visning");
  await expect(seen(page, "Provgatan 1")).toBeVisible();
  await expect(button(page, /kalender/i)).toBeVisible();
  await button(page, /Avboka/).click();
  await expect(button(page, /kalender/i)).toHaveCount(0);
});

test("a receipt is photographed, counted and can be taken away again", async ({ page }) => {
  await enter(page);
  await go(page, "/vardeboken");
  await button(page, "Spara").click();
  await expect(seen(page, "Skriv adressen.")).toBeVisible();
  await page.getByRole("textbox", { name: "Adress" }).fill("Hemgatan 4");
  await button(page, "Spara").click();
  await expect(page.getByRole("heading", { name: "Hemgatan 4" })).toBeVisible();
  await button(page, "Lägg till ett kvitto").click();
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Välj bild").click();
  await (await chooser).setFiles({ name: "kvitto.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
  await expect(seen(page, "Filen är med")).toBeVisible();
  await page.getByRole("textbox", { name: "Vad gäller det?" }).fill("Ny diskmaskin");
  await page.getByRole("textbox", { name: "Belopp i kronor" }).fill("7 490,50");
  await button(page, "Spara").click();
  await expect(seen(page, "Ny diskmaskin")).toBeVisible();
  await expect(seen(page, /7\s490,50\skr|7\s491\skr/)).toBeVisible();
  await expect(button(page, "Öppna kvittot: Ny diskmaskin")).toBeVisible();
  await button(page, "Ändra: Ny diskmaskin").click();
  await button(page, "Ta bort").click();
  await expect(page.getByText("Ny diskmaskin")).toHaveCount(0);
});

test("a seller signs with their name, and sees the thank you where they signed", async ({ page }) => {
  await enter(page);
  await go(page, "/forsaljning");
  await button(page, "Godkänn bilderna").click();
  await expect(seen(page, "Skriv ditt namn.")).toBeVisible();
  await page.getByRole("textbox", { name: /Skriv ditt namn för att svara/ }).first().fill("Kim Exempel");
  await button(page, "Godkänn bilderna").click();
  await expect(seen(page, /Du godkände bilderna/)).toBeVisible();
  await page.getByRole("textbox", { name: /Vad ska ändras/ }).fill("Skriv att köket är nytt.");
  await expect(button(page, "Skicka önskemålet")).toBeVisible();
  await page.getByRole("textbox", { name: /Skriv ditt namn för att svara/ }).first().fill("Kim Exempel");
  await button(page, "Skicka önskemålet").click();
  await expect(seen(page, /Du skickade ett önskemål/)).toBeVisible();
  await page.getByRole("checkbox", { name: /Göra i ordning/ }).click();
  await expect(seen(page, /Inget väntar på dig/)).toBeVisible();
});

test("a question is answered with its source, and nothing goes to an AI without a yes", async ({ page }) => {
  await enter(page);
  await go(page, "/fraga");
  await page.getByRole("textbox").filter({ visible: true }).fill("Hur mycket måste jag ha i kontantinsats?");
  await button(page, /Skicka|Fråga/).click();
  await expect(seen(page, /Konsumenternas/)).toBeVisible({ timeout: 15_000 });
  await go(page, "/konto");
  await expect(page.getByRole("checkbox", { name: /AI får läsa mina frågor/ })).not.toBeChecked();
});

test("the account can be removed in the app, and then nothing is left of it", async ({ page }) => {
  await enter(page);
  await go(page, "/konto");
  await button(page, "Radera mitt konto").click();
  await button(page, /Ja, radera/).click();
  await expect(button(page, "Logga in")).toBeVisible();
  await go(page, "/mitt-rum");
  await expect(page.getByText("Kims rum")).toHaveCount(0);
});

test("the key opens at once for whoever wants less movement", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, reducedMotion: "reduce", locale: "sv-SE" });
  const page = await context.newPage();
  await enter(page);
  await context.close();
});
