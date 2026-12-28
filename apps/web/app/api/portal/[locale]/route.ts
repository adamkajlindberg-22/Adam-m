import { isLocale, LOCALES } from "@ljuset/i18n";
import { getPortal } from "@/lib/data";

/** What the app reads. The same shape and the same rules as the pages: only what may be shown. */
export const dynamic = "force-static";
export const revalidate = 300;
export const generateStaticParams = () => LOCALES.map((locale) => ({ locale }));
export async function GET(_: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return isLocale(locale) ? Response.json(await getPortal(locale)) : new Response(null, { status: 404 });
}
