/** "HAMNGATAN 1" -> "Hamngatan 1", "SKVALTAGATAN 5B" -> "Skvaltagatan 5B". Mixed case is left as written. */
export function sentenceCase(value: string): string {
  const v = value.trim();
  if (v !== v.toLocaleUpperCase("sv")) return v;
  return v
    .split(/\s+/)
    .map((word, i) => {
      if (/\d/.test(word)) return word;
      const lower = word.toLocaleLowerCase("sv");
      return i === 0 ? lower.charAt(0).toLocaleUpperCase("sv") + lower.slice(1) : lower;
    })
    .join(" ");
}

export function cleanText(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Splits an agent's sales text into its leading "+ ..." points and the paragraphs that follow. */
export function splitSalesText(value: string): { highlights: string[]; description: string[] } {
  const lines = cleanText(value).split("\n");
  const highlights: string[] = [];
  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^[+•]\s*/.test(line)) highlights.push(line.replace(/^[+•]\s*/, "").trim());
    else if (line === "") {
      if (highlights.length) break;
    } else if (highlights.length) highlights.push(`${highlights.pop()} ${line}`);
    else break;
  }
  const description = lines
    .slice(i)
    .join("\n")
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, " ").trim())
    // The page has its own contact section.
    .filter((p) => p && !/^vid intresse kontakta ansvarig mäklare/i.test(p));
  return { highlights, description };
}
