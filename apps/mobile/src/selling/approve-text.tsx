import { useState } from "react";
import { View } from "react-native";
import { lastTextAnswer, lastTextRequest, newId, TEXT_VERSION, type AskedText } from "@ljuset/domain";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Action, Body, Display, Field, Quiet, Second } from "@/ui";
import { Sign } from "./sign";

/** The words as they stand on the page of the home. They are always in Swedish: that is what the listing says. */
function Words({ words: w }: { words: AskedText }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {w.headline ? (
        <Display size={32} level={3}>
          {w.headline}
        </Display>
      ) : null}
      {w.highlights.length > 0 && (
        <View style={{ gap: 4, paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent }}>
          {w.highlights.map((h) => (
            <Body key={h}>{h}</Body>
          ))}
        </View>
      )}
      {[...w.description, ...w.areaTexts].map((p, i) => (
        <Body key={i}>{p}</Body>
      ))}
    </View>
  );
}

/** Adam's question about the words, with a yes or a wish. */
export function ApproveText({ listingId }: { listingId: string }) {
  const { w: all, format, locale } = useWords();
  const w = all.sale.text;
  const { circle } = useMe();
  const request = lastTextRequest(circle, listingId);
  const last = request && lastTextAnswer(circle, request.id);
  const [note, setNote] = useState(last?.note ?? "");
  const [changing, setChanging] = useState(false);
  const [open, setOpen] = useState(false);
  if (!request) return null;
  const wish = note.trim();
  if (last && !changing)
    return (
      <View style={{ gap: 12 }}>
        <Display size={28} level={3}>
          {w.title}
        </Display>
        <Body live>{(last.says === "yes" ? w.saidYes : w.saidWish)(format.date(new Date(last.at)))}</Body>
        {last.note ? <Body soft>{last.note}</Body> : null}
        {open ? <Words words={request.words} /> : <Quiet label={w.show} onPress={() => setOpen(true)} />}
        <Second label={w.again} onPress={() => setChanging(true)} />
      </View>
    );
  return (
    <View style={{ gap: 20 }}>
      <Display size={32} level={3}>
        {w.title}
      </Display>
      <Body>{w.text}</Body>
      <Words words={request.words} />
      <Sign
        words={wish ? w.wish : w.terms}
        agreed={!wish}
        before={<Field label={w.note} more={w.noteHint} multiline maxLength={4000} value={note} onChangeText={setNote} />}
        buttons={(sign) => (
          <Action
            label={wish ? w.send : w.yes}
            onPress={sign((name) => {
              pocket.do({ do: "text", id: newId(), requestId: request.id, says: wish ? "changes" : "yes", name, ...(wish ? { note: wish } : {}), text: wish ? w.wish : w.terms, version: `${TEXT_VERSION} ${locale}` });
              setChanging(false);
            })}
          />
        )}
      />
    </View>
  );
}
