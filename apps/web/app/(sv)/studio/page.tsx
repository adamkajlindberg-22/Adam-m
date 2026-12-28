import { pagesFor } from "@/lib/pages";

/** Never kept: whether the door is open depends on who asks. */
export const dynamic = "force-dynamic";

const { metadata, Page } = pagesFor("sv").studio;
export { metadata };
export default Page;
