import { pagesFor } from "@/lib/pages";
import "../globals.css";

const { metadata, viewport, Layout } = pagesFor("en").layout;
export { metadata, viewport };
export default Layout;
