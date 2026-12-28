import { privacyPage } from "@/lib/pages/privacy";

/** Nothing on it but Adam's address, which may change. */
export const revalidate = 3600;

const { metadata, Page } = privacyPage("en");
export { metadata };
export default Page;
