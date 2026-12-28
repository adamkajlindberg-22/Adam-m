import { signInPage } from "@/lib/pages/signIn";

export const dynamic = "force-dynamic";

const { metadata, Page } = signInPage("sv");
export { metadata };
export default Page;
