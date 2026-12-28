import { pagesFor } from "@/lib/pages";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

const { generateMetadata, Page } = pagesFor("en").area;
export { generateMetadata };
export default Page;
