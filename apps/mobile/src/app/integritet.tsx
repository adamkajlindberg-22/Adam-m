import { View } from "react-native";
import { privacyTexts } from "@ljuset/i18n/privacy";
import { Screen } from "@/screen";
import { useTheme, useWords } from "@/settings";
import { Body, Display, Part } from "@/ui";

/** The same words as on the web, here so that they can be read before anyone signs in and without signal. */
export default function Privacy() {
  const t = useTheme();
  const { locale } = useWords();
  const p = privacyTexts(locale);
  return (
    <Screen gap={40}>
      <Part gap={16}>
        <Display size={44} level={1}>
          {p.title}
        </Display>
        <View style={{ paddingLeft: 16, borderLeftWidth: 1, borderColor: t.accent }}>
          <Body soft>{p.draft}</Body>
        </View>
      </Part>
      {p.parts.map((part) => (
        <Part key={part.title} title={part.title} size={28} gap={10}>
          {part.text.map((x) => (
            <Body key={x}>{x}</Body>
          ))}
        </Part>
      ))}
    </Screen>
  );
}
