import { get, indexFrom, keyFrom, put } from "./vault";

/** The only page anyone can read. It takes the key from the link, and lets whoever has it through to where they were going. */
const BASE = `/${location.pathname.split("/")[1]}/`;
const here = location.pathname === BASE || location.pathname === `${BASE}index.html`;
const form = document.querySelector("form")!;
const said = document.querySelector<HTMLElement>("[role=alert]")!;
const inLink = /#nyckel=([\w-]{43})/;

const show = (text = "") => {
  document.body.dataset.shut = "";
  said.textContent = text;
};
async function enter(link: string) {
  // Tried before it is kept, so that a wrong one is never remembered.
  await indexFrom(BASE, await keyFrom(link));
  await put("kept", "key", link);
  await navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE });
  await navigator.serviceWorker.ready;
  // The server only answers here itself when nothing stood between. Once more is enough, and never for ever.
  const tries = Number(sessionStorage.getItem("tries") ?? 0);
  if (!here && tries > 2) return show("Webbläsaren kan inte visa testversionen. Öppna länken i Safari eller Chrome, och inte i ett privat fönster.");
  sessionStorage.setItem("tries", String(here ? 0 : tries + 1));
  if (here) location.replace(`${BASE}oversikt/`);
  else location.reload();
}
const why = (e: unknown) => (e instanceof DOMException && e.name === "OperationError" ? "Nyckeln stämmer inte. Kopiera hela länken och försök igen." : "Det gick inte att öppna just nu. Kontrollera uppkopplingen och försök igen.");

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const link = inLink.exec(`#nyckel=${new FormData(form).get("key")}`.replace(/^#nyckel=.*#nyckel=/, "#nyckel="))?.[1];
  if (!link) return show("Det där är inte hela länken. Den slutar med nyckel= och 43 tecken.");
  said.textContent = "";
  enter(link).catch((x: unknown) => show(why(x)));
});
async function open() {
  if (!("serviceWorker" in navigator) || !crypto.subtle) return show("Webbläsaren kan inte visa testversionen. Öppna länken i Safari eller Chrome, och inte i ett privat fönster.");
  const given = inLink.exec(location.hash)?.[1];
  if (given) history.replaceState(null, "", location.pathname);
  const link = given ?? (await get<string>("kept", "key").catch(() => undefined));
  if (!link) return show();
  await enter(link).catch((e: unknown) => show(why(e)));
}
// Whoever opens the whole link where the locked page already is only changes what stands after the #.
addEventListener("hashchange", () => inLink.test(location.hash) && void open());
void open();
