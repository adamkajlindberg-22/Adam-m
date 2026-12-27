import type { Metadata } from "next";
import { sv } from "@ljuset/i18n";
import { getPortal } from "@/lib/data";
import { SavedView } from "@/views/SavedView";

export const metadata: Metadata = { title: sv.saved.title };

export default function Page() {
  return <SavedView portal={getPortal()} />;
}
