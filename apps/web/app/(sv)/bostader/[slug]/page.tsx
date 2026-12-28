import { pagesFor } from "@/lib/pages";

/** Viewings pass while nobody publishes anything, so the page is rebuilt every five minutes. */
export const revalidate = 300;

const { generateStaticParams, generateMetadata, Page } = pagesFor("sv").home;
export { generateMetadata, generateStaticParams };
export default Page;
