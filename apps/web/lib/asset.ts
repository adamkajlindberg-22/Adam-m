/** "/" on the real site. The single-file test version is served from a folder and uses "./". */
const BASE = process.env.NEXT_PUBLIC_ASSET_BASE ?? "/";
export const asset = (path: string) => BASE + path.replace(/^\//, "");
