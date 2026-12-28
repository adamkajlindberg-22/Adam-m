import { agentPage } from "@/lib/pages/agent";

/** Rebuilt at once after a reading of the source or an edit. The time is a safety net. */
export const revalidate = 300;

const { metadata, Page } = agentPage("sv");
export { metadata };
export default Page;
