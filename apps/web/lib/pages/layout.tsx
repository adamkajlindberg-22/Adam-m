import "server-only";
import type { Locale } from "@ljuset/i18n";
import { themeCss, themes } from "@ljuset/design";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Me } from "@/client/me";
import { fontCss, PRELOAD_FONTS } from "@/lib/font-css";
import { lightScript } from "@/lib/light-script";
import { placeScript } from "@/lib/place-script";
import { Words } from "@/lib/words";
import { pageParts } from "./common";

export function layoutPage(locale: Locale) {
  const { say } = pageParts(locale);
  return {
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
  };
}
