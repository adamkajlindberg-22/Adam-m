import { useLocalSearchParams } from "expo-router";
import type { LeadKind } from "@ljuset/domain";
import { Sheet } from "@/client/sheet";
import { LeadForm } from "@/homes/lead-form";
import { useWords } from "@/settings";
import { Body, Display } from "@/ui";

const KINDS: LeadKind[] = ["access", "valuation", "question"];
/** Asking for a key, or for whatever the link that led here is about. */
export default function Access() {
  const { say } = useWords();
  const { om } = useLocalSearchParams<{ om?: string }>();
  return (
    <Sheet>
      <Display size={48} level={1}>
        {say.entrance.key.title}
      </Display>
      <Body lead>{say.entrance.key.text}</Body>
      <LeadForm kinds={[...KINDS].sort((a, b) => Number(b === om) - Number(a === om))} />
    </Sheet>
  );
}
