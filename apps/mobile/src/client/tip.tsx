import { Share, View } from "react-native";
import { newTip } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Body, Display, Second } from "@/ui";

/** A link to pass on. It is made the first time it is asked for, so nobody has one without having wanted it. */
export function Tip() {
  const { w, locale } = useWords();
  const { person } = useMe();
  const { tip } = w.room;
  async function share() {
    const code = person!.tip ?? newTip();
    if (!person!.tip) pocket.do({ do: "tip", code });
    await Share.share({ message: tip.message(gateway.page(`/${locale === "en" ? "en" : ""}?tips=${code}#nyckeln`)) }).catch(() => {});
  }
  return (
    <View style={{ gap: 12 }}>
      <Display size={34}>{tip.title}</Display>
      <Body>{tip.text}</Body>
      <Second icon="share" label={tip.share} onPress={() => void share()} />
    </View>
  );
}
