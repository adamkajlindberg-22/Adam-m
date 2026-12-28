import { useEffect, useState } from "react";
import { View } from "react-native";
import { useNotices } from "@/phone/notifications";
import * as store from "@/phone/store";
import { useTheme, useWords } from "@/settings";
import { useMe } from "@/state";
import { Body, Display, Quiet, Second } from "@/ui";

const LATER = "notices-later";
/** Says what the notices are about before the phone puts its own question, since a phone only asks once. */
export function AskNotices() {
  const t = useTheme();
  const { a } = useWords();
  const { person } = useMe();
  const { state, failed, ask } = useNotices();
  const [later, setLater] = useState(true);
  useEffect(() => void store.read<boolean>(LATER).then((v) => setLater(!!v)), []);
  if (!person || later || (state !== "ask" && !failed)) return null;
  const n = a.notices;
  return (
    <View style={{ gap: 12, padding: 20, borderWidth: 1, borderColor: t.accent }}>
      <Display size={26} level={3}>
        {n.title}
      </Display>
      <Body>{n.text}</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <Second icon="bell" label={n.yes} onPress={() => void ask()} />
        <Quiet
          label={n.no}
          onPress={() => {
            setLater(true);
            void store.write(LATER, true);
          }}
        />
      </View>
      {failed && <Body alert>{n.failed}</Body>}
    </View>
  );
}
