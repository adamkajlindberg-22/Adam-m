import "server-only";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { themeCss, themes } from "@ljuset/design";
import { texts, type Locale } from "@ljuset/i18n";
import { studioTexts } from "@ljuset/i18n/studio";
import { AgentPage } from "@/views/AgentPage";
import { EntranceView } from "@/views/EntranceView";
import { HomesView } from "@/views/HomesView";
import { HomeView } from "@/views/HomeView";
import { StudioGate } from "@/studio/Gate";
import { SavedView } from "@/views/SavedView";
import { cardsOf } from "@ljuset/domain";
import { getPortal } from "./data";
import { fontCss, PRELOAD_FONTS } from "./font-css";
import { lightScript } from "./light-script";
import { placeScript } from "./place-script";
import { hasSession, studioExists } from "./studio-session";
import { Words } from "./words";

interface SlugProps {
  params: Promise<{ slug: string }>;
}

/**
 * Every page in one language. Swedish and English have route folders of their own, `app/(sv)` and `app/en`,
 * that hold nothing but these. A shared `[locale]` folder behind a rewrite confuses the router of Next,
 * which reads the first word of a Swedish address as a language and then asks for it without end.
 */
export function pagesFor(locale: Locale) {
  const { say } = texts(locale);
  const findHome = async (params: SlugProps["params"]) => {
    const { slug } = await params;
    const { homes } = await getPortal(locale);
    const i = homes.findIndex((h) => h.slug === slug);
    return { home: homes[i], next: homes.length > 1 ? homes[(i + 1) % homes.length] : undefined };
  };

  return {
    layout: {
      metadata: {
        title: { default: `${say.brand}, ${say.agent}`, template: `%s, ${say.brand}` },
        description: say.entrance.line,
        robots: { index: false, follow: false },
      } satisfies Metadata,
      viewport: { themeColor: themes.night.ground } satisfies Viewport,
      Layout: ({ children }: { children: ReactNode }) => (
        <html lang={locale} data-light="day" suppressHydrationWarning>
          <head>
            <style dangerouslySetInnerHTML={{ __html: fontCss + themeCss() }} />
            <script dangerouslySetInnerHTML={{ __html: lightScript }} />
            {PRELOAD_FONTS.map((href) => (
              <link key={href} rel="preload" as="font" type="font/woff2" href={href} crossOrigin="anonymous" />
            ))}
          </head>
          <body>
            <a href="#innehall" className="skip">
              {say.skip}
            </a>
            <Words locale={locale}>{children}</Words>
            <script dangerouslySetInnerHTML={{ __html: placeScript }} />
          </body>
        </html>
      ),
    },
    start: { Page: async () => <EntranceView portal={cardsOf(await getPortal(locale))} /> },
    homes: { metadata: { title: say.homes.title } satisfies Metadata, Page: async () => <HomesView portal={cardsOf(await getPortal(locale))} /> },
    saved: { metadata: { title: say.saved.title } satisfies Metadata, Page: async () => <SavedView portal={cardsOf(await getPortal(locale))} /> },
    agent: { metadata: { title: say.agent } satisfies Metadata, Page: async () => <AgentPage portal={cardsOf(await getPortal(locale))} /> },
    studio: {
      metadata: { title: studioTexts(locale).title } satisfies Metadata,
      Page: async () => {
        if (!studioExists()) notFound();
        return <StudioGate open={await hasSession()} />;
      },
    },
    home: {
      generateStaticParams: async () => (await getPortal(locale)).homes.map(({ slug }) => ({ slug })),
      generateMetadata: async ({ params }: SlugProps): Promise<Metadata> => {
        const { home } = await findHome(params);
        return home ? { title: home.address, description: home.headline } : {};
      },
      Page: async ({ params }: SlugProps) => {
        const { home, next } = await findHome(params);
        if (!home) notFound();
        const { agent, syncedAt } = await getPortal(locale);
        return <HomeView home={home} next={next && { slug: next.slug, address: next.address, hero: next.hero, heroFocus: next.heroFocus }} agent={agent} syncedAt={syncedAt} now={new Date().toISOString()} />;
      },
    },
  };
}
