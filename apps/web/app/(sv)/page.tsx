import { pagesFor } from "@/lib/pages";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

export default pagesFor("sv").start.Page;
