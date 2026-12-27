import { getPortal } from "@/lib/data";
import { EntranceView } from "@/views/EntranceView";

export default function Page() {
  return <EntranceView portal={getPortal()} />;
}
