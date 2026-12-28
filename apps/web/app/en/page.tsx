import { startPage } from "@/lib/pages/start";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

export default startPage("en").Page;
