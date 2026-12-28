import { pagesFor } from "@/lib/pages";

/** Short for a visitor, whole for whoever has a key to it. */
export const dynamic = "force-dynamic";

const { generateMetadata, Page } = pagesFor("sv").home;
export { generateMetadata };
export default Page;
