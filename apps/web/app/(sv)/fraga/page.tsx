import { askPage } from "@/lib/pages/ask";

/** What is shown depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = askPage("sv");
export { metadata };
export default Page;
