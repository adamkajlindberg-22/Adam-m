import "server-only";
import type { Locale } from "@ljuset/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Me } from "@/client/me";
import { getPortalForMe } from "@/lib/data";
import { openingScript } from "@/lib/light-script";
import { HomeView } from "@/views/HomeView";
import { pageParts, type SlugProps } from "./common";

export function homePage(locale: Locale) {
  const { mine, findHome } = pageParts(locale);
  return {
    generateMetadata: async ({ params }: SlugProps): Promise<Metadata> => {
      const { home } = await findHome(params);
      return home ? { title: home.address, description: home.headline } : {};
    },
    Page: async ({ params }: SlugProps) => {
      const { home, next } = await findHome(params);
      if (!home) notFound();
      const { agent, syncedAt, guide } = await getPortalForMe(locale);
      const circle = await mine();
      const page = <HomeView home={home} next={next && { slug: next.slug, address: next.address, hero: next.hero, heroFocus: next.heroFocus }} agent={agent} syncedAt={syncedAt} now={new Date().toISOString()} rates={guide?.rates} />;
      return (
        <>
          {home.direction?.light && <script dangerouslySetInnerHTML={{ __html: openingScript(home.direction.light) }} />}
          {circle ? <Me initial={circle}>{page}</Me> : page}
        </>
      );
    },
  };
}
