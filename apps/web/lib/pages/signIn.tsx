import "server-only";
import type { Locale } from "@ljuset/i18n";
import { worksHere } from "@ljuset/server";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SignInView } from "@/client/SignInView";
import { currentSession, hasAccounts } from "@/lib/session";
import { pageParts } from "./common";

export function signInPage(locale: Locale) {
  const { words, routes } = pageParts(locale);
  return {
    metadata: { title: words.signIn.title } satisfies Metadata,
    Page: async () => {
      if (!hasAccounts()) notFound();
      const session = await currentSession();
      if (session) redirect(worksHere(session) ? routes.studio : routes.room);
      return <SignInView />;
    },
  };
}
