import { router } from "expo-router";
import { useWords } from "@/settings";
import { Part, Quiet } from "@/ui";

/** What helps whoever is about to buy or sell, whether they have a key or not. */
export function GoodToHave() {
  const { a } = useWords();
  return (
    <Part title={a.good.title} size={30} gap={4}>
      <Quiet label={a.good.guide} accessibilityRole="link" onPress={() => router.push("/sa-gar-det-till")} />
      <Quiet label={a.good.sums} accessibilityRole="link" onPress={() => router.push("/kalkyler")} />
    </Part>
  );
}
