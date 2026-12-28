import { bookPage } from "@/lib/pages/book";

export const dynamic = "force-dynamic";

const { metadata, Page } = bookPage("en");
export { metadata };
export default Page;
