import { isLocale } from "@ljuset/i18n";
import { answer, forClient, no } from "@/lib/api";
import { getPortalForMe } from "@/lib/data";

export const dynamic = "force-dynamic";
/** The homes as whoever is signed in may see them. The app keeps them for when there is no signal. */
export const GET = forClient(async ({ request }) => {
  const locale = new URL(request.url).pathname.split("/").pop();
  return isLocale(locale) ? answer(await getPortalForMe(locale)) : no("input", 404);
});
