const LETTER = String.raw`\p{L}\p{N}_`;
const EDGE = `(?:(?<=[${LETTER}])(?![${LETTER}])|(?<![${LETTER}])(?=[${LETTER}]))`;
/** In JavaScript \b and \w know only the letters a to z, so å, ä and ö would end a word. Here they are letters like the rest. */
export const words = (re: RegExp, flags = "u"): RegExp => new RegExp(re.source.replaceAll("\\b", EDGE).replaceAll("\\w", `[${LETTER}]`), flags);
