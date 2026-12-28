import { router } from "expo-router";
import { Screen } from "@/screen";
import { useWords } from "@/settings";
import { Action, Notice } from "@/ui";

/** An old link, or a page that only the website has. */
export default function NotFound() {
  const { say } = useWords();
  return (
    <Screen>
      <Notice title={say.notFound.title} text={say.notFound.text}>
        <Action label={say.notFound.action} onPress={() => router.replace("/")} />
      </Notice>
    </Screen>
  );
}
