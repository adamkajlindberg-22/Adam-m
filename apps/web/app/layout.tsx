import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { themeCss, themes } from "@ljuset/design";
import { sv } from "@ljuset/i18n";
import { fontCss, PRELOAD_FONTS } from "@/lib/font-css";
import { lightScript } from "@/lib/light-script";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${sv.brand}, ${sv.agent}`, template: `%s, ${sv.brand}` },
  description: sv.entrance.line,
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: themes.night.ground };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="sv" data-light="day" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: fontCss + themeCss() }} />
        <script dangerouslySetInnerHTML={{ __html: lightScript }} />
        {PRELOAD_FONTS.map((href) => (
          <link key={href} rel="preload" as="font" type="font/woff2" href={href} crossOrigin="anonymous" />
        ))}
      </head>
      <body>
        <a href="#innehall" className="skip">
          {sv.skip}
        </a>
        {children}
      </body>
    </html>
  );
}
