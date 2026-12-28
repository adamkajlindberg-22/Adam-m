import { calculatorsPage } from "@/lib/pages/calculators";

/** What is shown depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = calculatorsPage("en");
export { metadata };
export default Page;
