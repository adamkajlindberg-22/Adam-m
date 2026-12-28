import "server-only";
import type { Metadata, Viewport } from "next";
import { notFound, redirect } from "next/navigation";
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
import { factorsOf, openOwn, peekKey, worksHere } from "@ljuset/server";
import { clientTexts } from "@ljuset/i18n/client";
import { AccountView } from "@/client/AccountView";
import { KeyView, type KeyPage } from "@/client/KeyView";
import { Me } from "@/client/me";
import { RoomView } from "@/client/RoomView";
import { SignInView } from "@/client/SignInView";
import { getPortal, getPortalForMe } from "./data";
import { fontCss, PRELOAD_FONTS } from "./font-css";
import { routesFor } from "./routes";
import { lightScript } from "./light-script";
import { placeScript } from "./place-script";
import { currentSession, hasAccounts, staffSession, studioExists } from "./session";
import { database } from "./server";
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
  const words = clientTexts(locale);
  const routes = routesFor(locale);
  /** Whoever is signed in as a client, with everything the portal has about them. */
  const mine = async () => {
    const session = await currentSession().catch(() => undefined);
    return session && !worksHere(session) ? openOwn(database()!, session.personId) : undefined;
  };
  const onlyMine = async () => {
    if (!hasAccounts()) notFound();
    const session = await currentSession();
    if (!session) redirect(routes.signIn);
    if (worksHere(session)) redirect(routes.studio);
    return (await mine())!;
  };
  const findHome = async (params: SlugProps["params"]) => {
    const { slug } = await params;
    const { homes } = await getPortalForMe(locale);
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
            <Words locale={locale}>
              <Me>{children}</Me>
            </Words>
            <script dangerouslySetInnerHTML={{ __html: placeScript }} />
          </body>
        </html>
      ),
    },
    start: { Page: async () => <EntranceView portal={cardsOf(await getPortal(locale))} /> },
    homes: { metadata: { title: say.homes.title } satisfies Metadata, Page: async () => <HomesView portal={cardsOf(await getPortalForMe(locale))} /> },
    saved: { metadata: { title: say.saved.title } satisfies Metadata, Page: async () => <SavedView portal={cardsOf(await getPortalForMe(locale))} /> },
    agent: { metadata: { title: say.agent } satisfies Metadata, Page: async () => <AgentPage portal={cardsOf(await getPortal(locale))} /> },
    studio: {
      metadata: { title: studioTexts(locale).title } satisfies Metadata,
      Page: async () => {
        if (!studioExists()) notFound();
        const session = await currentSession();
        const inside = !!(await staffSession());
        const factors = session && worksHere(session) && !inside ? await factorsOf(database()!, session.personId) : undefined;
        return <StudioGate start={inside ? "inside" : factors ? (factors.phone || factors.passkeys.length ? "second" : "set-up") : "key"} have={factors && { phone: factors.phone, passkey: factors.passkeys.length > 0 }} me={session?.personId} />;
      },
    },
    home: {
      generateMetadata: async ({ params }: SlugProps): Promise<Metadata> => {
        const { home } = await findHome(params);
        return home ? { title: home.address, description: home.headline } : {};
      },
      Page: async ({ params }: SlugProps) => {
        const { home, next } = await findHome(params);
        if (!home) notFound();
        const { agent, syncedAt } = await getPortalForMe(locale);
        const circle = await mine();
        const page = <HomeView home={home} next={next && { slug: next.slug, address: next.address, hero: next.hero, heroFocus: next.heroFocus }} agent={agent} syncedAt={syncedAt} now={new Date().toISOString()} />;
        return circle ? <Me initial={circle}>{page}</Me> : page;
      },
    },
    key: {
      metadata: { title: words.key.open, referrer: "no-referrer" } satisfies Metadata,
      /** Looking at a key uses nothing up, so a mail program that opens links on its own does no harm. */
      Page: async ({ params }: { params: Promise<{ code: string }> }) => {
        const { code } = await params;
        if (!hasAccounts()) notFound();
        const session = await currentSession();
        // Adam trying his own sign is not a guest at his own viewing.
        const peek = await peekKey(database()!, code, session && !worksHere(session) ? session.personId : undefined);
        const { homes } = await getPortal(locale);
        const home = homes.find((h) => h.id === peek.listingId);
        const seen = home ?? homes[0];
        const page: KeyPage = {
          code,
          door: peek.door,
          kind: peek.kind,
          name: peek.name,
          greeting: peek.greeting,
          ...(seen ? { behind: { picture: seen.hero, focus: seen.heroFocus } } : {}),
          ...(home ? { home: { slug: home.slug, address: home.address } } : {}),
        };
        return <KeyView key={code} page={page} />;
      },
    },
    signIn: {
      metadata: { title: words.signIn.title } satisfies Metadata,
      Page: async () => {
        if (!hasAccounts()) notFound();
        const session = await currentSession();
        if (session) redirect(worksHere(session) ? routes.studio : routes.room);
        return <SignInView />;
      },
    },
    room: {
      metadata: { title: say.nav.room } satisfies Metadata,
      Page: async () => {
        const circle = await onlyMine();
        return (
          <Me initial={circle}>
            <RoomView portal={cardsOf(await getPortalForMe(locale))} now={new Date().toISOString()} />
          </Me>
        );
      },
    },
    account: {
      metadata: { title: words.account.title } satisfies Metadata,
      Page: async () => {
        const circle = await onlyMine();
        const { agent, syncedAt } = await getPortal(locale);
        return (
          <Me initial={circle}>
            <AccountView agent={agent} syncedAt={syncedAt} />
          </Me>
        );
      },
    },
  };
}
