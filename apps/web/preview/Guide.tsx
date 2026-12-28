import { entriesOf, guideOf } from "@ljuset/domain/knowledge";
import type { KnowledgeLayer, Portal } from "@ljuset/domain";
import { GuideView } from "@/views/GuideView";

/** Brings the whole of what the portal knows, so it is fetched when it is opened. */
export default function Guide({ portal, layer }: { portal: Portal; layer?: KnowledgeLayer }) {
  return <GuideView guide={guideOf(entriesOf(layer))} agent={portal.agent} syncedAt={portal.syncedAt} />;
}
