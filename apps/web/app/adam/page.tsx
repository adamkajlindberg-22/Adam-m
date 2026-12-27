import type { Metadata } from "next";
import { sv } from "@ljuset/i18n";
import { getPortal } from "@/lib/data";
import { AgentPage } from "@/views/AgentPage";

export const metadata: Metadata = { title: sv.agent };

export default function Page() {
  return <AgentPage portal={getPortal()} />;
}
