import { pagesFor } from "@/lib/pages";

export const dynamic = "force-dynamic";

const { metadata, Page } = pagesFor("en").key;
export { metadata };
export default Page;
