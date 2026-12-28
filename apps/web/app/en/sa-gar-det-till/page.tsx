import { guidePage } from "@/lib/pages/guide";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

const { metadata, Page } = guidePage("en");
export { metadata };
export default Page;
