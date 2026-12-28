import { hrefOf } from "@/phone/links";

/** Links from mail, from the camera and from notices, in either language. */
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return String(hrefOf(path.replace(/^ljusethemma:\/\/\/?/, "/")));
  } catch {
    return "/";
  }
}
