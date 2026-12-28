import { studioPage } from "@/lib/pages/studio";

/** Never kept: whether the door is open depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = studioPage("en");
export { metadata };
export default Page;
