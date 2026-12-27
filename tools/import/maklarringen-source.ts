import { parseAgent, parseListing, readPageData, SourceFormatError } from "@ljuset/domain/maklarringen";
import type { ListingSource, SourceSnapshot } from "@ljuset/domain";

const ORIGIN = "https://www.maklarringen.se";

async function page(url: string, tries = 3): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { "accept-language": "sv" }, signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${res.status} for ${url}`);
      return await res.text();
    } catch (error) {
      if (i === tries) throw error;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

/** The agent's public page at Mäklarringen. Stands in until Vitec Connect is approved. */
export function maklarringenSource(profilePath: string): ListingSource {
  return {
    name: "maklarringen.se",
    async snapshot(agentId): Promise<SourceSnapshot> {
      const html = await page(ORIGIN + profilePath);
      const { agent, listingSlugs } = parseAgent(readPageData(html));
      if (agent.id !== agentId) throw new SourceFormatError(`The profile belongs to ${agent.id}, not ${agentId}`);
      const paths = new Set(html.match(/\/maklare\/[^"'\\\s?#]+-obj[a-z0-9_]+/gi));
      const listings = [];
      for (const { slug } of listingSlugs) {
        const path = [...paths].find((p) => p.endsWith(`/${slug}`));
        if (!path) throw new SourceFormatError(`No link to ${slug} on the profile`);
        const data = readPageData(await page(ORIGIN + path));
        if (data.AssignmentBrokerId !== agentId) {
          console.warn(`skipped ${slug}: another agent is responsible`);
          continue;
        }
        listings.push(parseListing(data, ORIGIN + path));
      }
      return { source: "maklarringen.se", fetchedAt: new Date().toISOString(), agent, listings };
    },
  };
}
