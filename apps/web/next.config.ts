import type { NextConfig } from "next";

const config: NextConfig = {
  // The tests run a copy of the build, so what they write never ends up among the real pages.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@ljuset/concierge", "@ljuset/darkroom", "@ljuset/design", "@ljuset/domain", "@ljuset/i18n", "@ljuset/server"],
  serverExternalPackages: ["postgres", "sharp", "pdf-lib", "@simplewebauthn/server", "@anthropic-ai/sdk", "unpdf", "tesseract.js", "@tesseract.js-data/swe", "@napi-rs/canvas"],
  // Pages made for one person are asked for again at every visit, also when one goes back to them.
  experimental: { staleTimes: { dynamic: 0, static: 300 } },
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Closed to search engines until Adam opens it.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
};
export default config;
