import { isLocale } from "@ljuset/i18n";
import { answer, guard, no, readJson } from "@/lib/api";
import { lookAtKey } from "@/lib/key-page";
import { hasAccounts } from "@/lib/session";

export const dynamic = "force-dynamic";
/** What the app shows before a key is turned. The code never stands in an address, so it is not left in any log. */
export const POST = (request: Request) =>
  guard(async () => {
    if (!hasAccounts()) return no("closed", 404);
    const { code, locale } = (await readJson(request)) as { code?: unknown; locale?: string };
    return answer(await lookAtKey(String(code ?? ""), isLocale(locale) ? locale : "sv"));
  });
