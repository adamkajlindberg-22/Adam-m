/**
 * "/en/bostader/x#visning" becomes "#en-x--visning" and "/nyckel/abc" becomes "#nyckel-abc": the link viewer only
 * keeps a plain name after the hash.
 */
export function hashOf(href: string) {
  const english = href === "/en" || href.startsWith("/en/") || href.startsWith("/en#");
  const [path = "", section] = (english ? href.slice(3) : href).split("#");
  const steps = path.split("/").filter(Boolean);
  const page = steps[0] === "nyckel" ? steps.join("-") : steps.at(-1);
  return `#${english ? "en-" : ""}${[page, section].filter(Boolean).join("--") || "start"}`;
}
export const isStudio = (page: string) => page === "studio" || page.startsWith("studio-");
export function parseHash(hash: string): { locale: "sv" | "en"; page: string; section?: string } {
  const name = hash.slice(1) || "start";
  const locale = name.startsWith("en-") ? "en" : "sv";
  const rest = locale === "en" ? name.slice(3) : name;
  if (isStudio(rest)) return { locale, page: rest };
  const [page = "start", section] = rest.split("--");
  return { locale, page, section };
}

/** A view of the Studio as a plain name of letters, digits and hyphens, and back again: "hem-A_1.pictures" is "hem-A---1--pictures". */
export const nameOf = (view: string) => view.replaceAll("_", "---").replaceAll(".", "--");
export const viewOf = (page: string) => page.replace(/^studio-?/, "").replaceAll("---", "_").replaceAll("--", ".");
