import { accountPage } from "@/lib/pages/account";

export const dynamic = "force-dynamic";

const { metadata, Page } = accountPage("sv");
export { metadata };
export default Page;
