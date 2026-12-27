export const hashOf = (href: string) => (href === "/" ? "#start" : href.startsWith("/#") ? href.slice(1) : `#${href.split("/").at(-1)}`);
