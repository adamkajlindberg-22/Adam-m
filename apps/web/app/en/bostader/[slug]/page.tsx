import { homePage } from "@/lib/pages/home";

/** Short for a visitor, whole for whoever has a key to it. */
export const dynamic = "force-dynamic";

const { generateMetadata, Page } = homePage("en");
export { generateMetadata };
export default Page;
