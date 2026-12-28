import { areaPage } from "@/lib/pages/area";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

const { generateMetadata, Page } = areaPage("en");
export { generateMetadata };
export default Page;
