import type { AnchorHTMLAttributes, Ref } from "react";
import { hashOf } from "./hash";

/** Stands in for next/link in the single-file version, where every page is a #name. */
export default function Link({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; ref?: Ref<HTMLAnchorElement> }) {
  return <a href={hashOf(href)} {...rest} />;
}
