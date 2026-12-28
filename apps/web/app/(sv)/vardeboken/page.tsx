import { bookPage } from "@/lib/pages/book";

export const dynamic = "force-dynamic";

const { metadata, Page } = bookPage("sv");
export { metadata };
export default Page;
