import { pagesFor } from "@/lib/pages";

export const dynamic = "force-dynamic";

const { metadata, Page } = pagesFor("sv").book;
export { metadata };
export default Page;
