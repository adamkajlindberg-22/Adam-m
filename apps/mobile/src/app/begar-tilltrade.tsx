import { Sheet } from "@/client/sheet";
import { LeadForm } from "@/homes/lead-form";
import { useWords } from "@/settings";
import { Body, Display } from "@/ui";

/** Asking for a key. */
export default function Access() {
  const { say } = useWords();
  return (
    <Sheet>
      <Display size={48} level={1}>
        {say.entrance.key.title}
      </Display>
      <Body lead>{say.entrance.key.text}</Body>
      <LeadForm kinds={["access", "valuation", "question"]} />
    </Sheet>
  );
}
