import { getPortal } from "@/lib/data";

/** What the app reads. The same shape and the same rules as the pages: only what may be shown. */
export const dynamic = "force-static";
export const GET = () => Response.json(getPortal());
