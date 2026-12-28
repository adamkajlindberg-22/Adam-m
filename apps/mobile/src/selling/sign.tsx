import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { useTheme, useWords } from "@/settings";
import { useMe } from "@/state";
import { Body, Field } from "@/ui";

/** What the seller agrees to, word for word, and their name under it. `buttons` get a way to answer that first looks for the name. */
export function Sign({ words, agreed, before, buttons }: { words: string; agreed: boolean; before?: ReactNode; buttons: (sign: (answer: (name: string) => void) => () => void) => ReactNode }) {
  const theme = useTheme();
  const { t } = useWords();
  const { person } = useMe();
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  const sign = (answer: (name: string) => void) => () => (name.trim() ? answer(name.trim()) : setMissing(true));
  return (
    <View style={{ gap: 20, padding: 20, borderWidth: 1, borderColor: theme.line }}>
      {before}
      <View style={agreed ? { paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent } : undefined}>
        <Body live>{words}</Body>
      </View>
      <Field label={t.room.sell.name} hint={person?.name} value={name} autoComplete="name" textContentType="name" autoCapitalize="words" error={missing ? t.account.wrong.name : undefined} onChangeText={(v) => (setName(v), setMissing(false))} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{buttons(sign)}</View>
    </View>
  );
}
