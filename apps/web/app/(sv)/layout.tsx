import { pagesFor } from "@/lib/pages";
import "../globals.css";

const { metadata, viewport, Layout } = pagesFor("sv").layout;
export { metadata, viewport };
export default Layout;
