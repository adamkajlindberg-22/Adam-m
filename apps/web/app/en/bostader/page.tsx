import { homesPage } from "@/lib/pages/homes";

/** What is shown depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = homesPage("en");
export { metadata };
export default Page;
