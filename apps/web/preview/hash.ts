/** "/en/bostader/x" becomes "#en-x": the link viewer only keeps a plain name after the hash. */
export function hashOf(href: string) {
  const english = href === "/en" || href.startsWith("/en/") || href.startsWith("/en#");
  const path = english ? href.slice(3) : href;
  const name = path.includes("#") ? path.split("#")[1] : path.split("/").at(-1) || "start";
  return `#${english ? "en-" : ""}${name}`;
}
export const parseHash = (hash: string) => {
  const name = hash.slice(1) || "start";
  return name.startsWith("en-") ? ({ locale: "en", page: name.slice(3) } as const) : ({ locale: "sv", page: name } as const);
};

/** A view of the Studio as a plain name of letters, digits and hyphens, and back again: "hem-A_1.pictures" is "hem-A---1--pictures". */
export const nameOf = (view: string) => view.replaceAll("_", "---").replaceAll(".", "--");
export const viewOf = (page: string) => page.replace(/^studio-?/, "").replaceAll("---", "_").replaceAll("--", ".");
export const isStudio = (page: string) => page === "studio" || page.startsWith("studio-");
