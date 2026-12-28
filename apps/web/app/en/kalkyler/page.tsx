import { pagesFor } from "@/lib/pages";

/** What is shown depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = pagesFor("en").calculators;
export { metadata };
export default Page;
