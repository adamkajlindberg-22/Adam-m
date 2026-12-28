import { savedPage } from "@/lib/pages/saved";

/** What is shown depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = savedPage("sv");
export { metadata };
export default Page;
