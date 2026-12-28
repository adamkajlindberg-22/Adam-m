import { router } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Screen } from "@/screen";
import { useWords } from "@/settings";
import { Action, Body, Display, Part, Quiet, Second } from "@/ui";

/** What stands in the place of a page that needs a key. */
export function Door({ title, text, below }: { title?: string; text?: string; below?: { title: string; content: ReactNode } }) {
  const { a } = useWords();
  return (
    <Screen tab>
      <Part gap={16}>
        <Display size={title ? 44 : 56} level={1}>
          {title ?? a.account.closed.title}
        </Display>
        <Body lead>{text ?? a.account.closed.text}</Body>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingTop: 8 }}>
          <Action label={a.account.signIn} onPress={() => router.push("/logga-in")} />
          <Second label={a.account.access} onPress={() => router.push("/begar-tilltrade")} />
        </View>
        <Quiet icon="scan" label={a.viewing.scan} onPress={() => router.push("/skanna")} />
      </Part>
      {below && (
        <Part title={below.title} size={28} gap={4}>
          {below.content}
        </Part>
      )}
    </Screen>
  );
}
