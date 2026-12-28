import { parseAgent, parseListing, readPageData, SourceFormatError } from "@ljuset/domain/maklarringen";
import type { Listing, ListingSource, SourceSnapshot } from "@ljuset/domain";

export const ADAM = { id: "HAN6A24CDF57AB84749A582A15E7B687B76", profile: "/maklare/taby/maklare/adam-lindberg" };
const ORIGIN = "https://www.maklarringen.se";

async function page(url: string, tries = 3): Promise<string> {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: { "accept-language": "sv" }, cache: "no-store", signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`${res.status} for ${url}`);
      return await res.text();
    } catch (error) {
      if (i === tries) throw error;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

/** Adam's public profile at Mäklarringen and the page of every home on it. `origin` is only changed by tests. */
export function maklarringenSource(profilePath = ADAM.profile, origin = ORIGIN): ListingSource {
  return {
    name: "maklarringen.se",
    async snapshot(agentId): Promise<SourceSnapshot> {
      const html = await page(origin + profilePath);
      const { agent, listingSlugs } = parseAgent(readPageData(html));
      if (agent.id !== agentId) throw new SourceFormatError(`The profile belongs to ${agent.id}, not ${agentId}`);
      const paths = new Set(html.match(/\/maklare\/[^"'\\\s?#]+-obj[a-z0-9_]+/gi));
      const listings: Listing[] = [];
      const unreadable: { id: string; message: string }[] = [];
      // One at a time: a handful of pages an hour should not be noticed by the one who serves them.
      for (const { id, slug } of listingSlugs) {
        const path = [...paths].find((p) => p.endsWith(`/${slug}`));
        if (!path) throw new SourceFormatError(`No link to ${slug} on the profile`);
        const html = await page(origin + path);
        try {
          const data = readPageData(html);
          if (data.AssignmentBrokerId === agentId) listings.push(parseListing(data, ORIGIN + path));
          else console.warn(`skipped ${slug}: another agent is responsible`);
        } catch (error) {
          // One odd page must not stop the news about the other homes.
          unreadable.push({ id, message: (error as Error).message });
        }
      }
      if (listingSlugs.length && unreadable.length === listingSlugs.length) throw new SourceFormatError(unreadable[0]!.message);
      return { source: "maklarringen.se", fetchedAt: new Date().toISOString(), agent, listings, unreadable };
    },
  };
}
