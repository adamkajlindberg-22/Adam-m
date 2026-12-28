import { homesPage } from "@/lib/pages/homes";

/** What is shown depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = homesPage("sv");
export { metadata };
export default Page;
