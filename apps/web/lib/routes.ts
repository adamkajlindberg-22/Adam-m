export const routes = {
  start: "/",
  homes: "/bostader",
  home: (slug: string) => `/bostader/${slug}`,
  saved: "/sparade",
  agent: "/adam",
  key: "/#nyckeln",
} as const;
