import { accountPage } from "@/lib/pages/account";

export const dynamic = "force-dynamic";

const { metadata, Page } = accountPage("en");
export { metadata };
export default Page;
