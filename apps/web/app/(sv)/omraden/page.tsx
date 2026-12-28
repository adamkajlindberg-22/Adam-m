import { areasPage } from "@/lib/pages/areas";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

const { metadata, Page } = areasPage("sv");
export { metadata };
export default Page;
