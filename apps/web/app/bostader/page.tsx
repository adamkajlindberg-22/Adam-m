import type { Metadata } from "next";
import { sv } from "@ljuset/i18n";
import { getPortal } from "@/lib/data";
import { HomesView } from "@/views/HomesView";

export const metadata: Metadata = { title: sv.homes.title };

export default function Page() {
  return <HomesView portal={getPortal()} />;
}
