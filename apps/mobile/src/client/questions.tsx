import { useState } from "react";
import { View } from "react-native";
import { newId, type Home } from "@ljuset/domain";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Action, Body, Choice, Display, Field } from "@/ui";

/** Asking Adam, and what he has answered. `about` names a home, or is empty for what belongs to no home. */
export function Questions({ homes, about: only, title, text: lead }: { homes: Home[]; about?: string; title?: string; text?: string }) {
  const theme = useTheme();
  const { t, format } = useWords();
  const { circle } = useMe();
  const [about, setAbout] = useState(only ?? "");
  const [text, setText] = useState("");
  const asked = circle.questions.filter((q) => only === undefined || (q.listingId ?? "") === only).reverse();
  const home = (id?: string) => homes.find((h) => h.id === id)?.address;
  const date = (iso: string) => format.date(new Date(iso));
  return (
    <View style={{ gap: 20 }}>
      <Display size={34}>{title ?? t.room.ask}</Display>
      {lead ? <Body lead>{lead}</Body> : null}
      {only === undefined && homes.length > 0 && <Choice label={t.room.about} value={about} onChange={setAbout} options={[{ value: "", label: t.room.aboutNone }, ...homes.map((h) => ({ value: h.id, label: h.address }))]} />}
      <Field label={t.room.askLabel} multiline maxLength={4000} value={text} onChangeText={setText} />
      <Action
        label={t.room.askSend}
        disabled={!text.trim()}
        onPress={() => {
          pocket.do({ do: "ask", id: newId(), kind: "question", text: text.trim(), ...(about ? { listingId: about } : {}) });
          setText("");
        }}
      />
      {asked.length > 0 && (
        <View accessibilityLiveRegion="polite" style={{ gap: 24, paddingTop: 8 }}>
          {asked.map((q) => (
            <View key={q.id} style={{ gap: 6 }}>
              <Body small soft>
                {[t.room.asked(date(q.at)), home(q.listingId)].filter(Boolean).join(", ")}
              </Body>
              <Body>{q.text}</Body>
              {q.answer ? (
                <View style={{ gap: 4, paddingLeft: 16, marginTop: 4, borderLeftWidth: 1, borderColor: theme.accent }}>
                  <Body lead>{q.answer}</Body>
                  <Body small soft>
                    {t.room.answered(date(q.answeredAt!))}
                  </Body>
                </View>
              ) : (
                <Body small soft>
                  {t.room.waiting}
                </Body>
              )}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
