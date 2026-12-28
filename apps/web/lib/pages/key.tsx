import "server-only";
import type { Locale } from "@ljuset/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KeyView } from "@/client/KeyView";
import { lookAtKey } from "@/lib/key-page";
import { hasAccounts } from "@/lib/session";
import { pageParts } from "./common";

export function keyPage(locale: Locale) {
  const { words } = pageParts(locale);
  return {
    metadata: { title: words.key.open, referrer: "no-referrer" } satisfies Metadata,
    Page: async ({ params }: { params: Promise<{ code: string }> }) => {
      const { code } = await params;
      if (!hasAccounts()) notFound();
      return <KeyView key={code} page={await lookAtKey(code, locale)} />;
    },
  };
}
