import { isCode } from "@ljuset/domain";
import type { Href } from "expo-router";

const PAGES = new Set(["/", "/fraga", "/konto", "/mitt-rum", "/visning", "/forsaljning", "/vardeboken", "/presentation", "/logga-in", "/begar-tilltrade", "/skanna", "/integritet", "/kalkyler", "/sa-gar-det-till"]);
/** The app has the same addresses as the web, so a link opens the same page in either. What only the web has leads to the first page. */
export function hrefOf(address: string): Href {
  const [, path = "/", hash] = /^(?:https?:\/\/[^/]+)?(?:\/en(?=\/|$|#|\?))?([^?#]*)(?:\?[^#]*)?(#.*)?$/.exec(address) ?? [];
  const clean = path.replace(/\/+$/, "") || "/";
  if (/^\/nyckel\/[^/]+$/.test(clean) || /^\/bostader\/[^/]+$/.test(clean) || /^\/visningspass\/[^/]+$/.test(clean)) return `${clean}${hash ?? ""}` as Href;
  return (PAGES.has(clean) ? `${clean}${hash ?? ""}` : "/") as Href;
}
/** The same for a link as the phone hands it over, which may begin with the app's own scheme. */
export const hrefOfLink = (link: string): Href => hrefOf(link.replace(/^ljusethemma:\/\/\/?/, "/"));
/** The code in whatever a camera has read or a client has pasted: a whole link, or the code by itself. */
export function codeIn(text: string): string | undefined {
  const found = /(?:^|\/nyckel\/)([a-z0-9]{26})(?:[?#/]|$)/.exec(text.trim())?.[1];
  return found && isCode(found) ? found : undefined;
}
