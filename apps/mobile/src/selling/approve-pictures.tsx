import { useState } from "react";
import { View } from "react-native";
import { lastAnswer, lastRequest, newId, PICTURES_VERSION, viewToPicture, type Picture } from "@ljuset/domain";
import { Gallery, Labelled } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Action, Body, Display, Field, Quiet, Second } from "@/ui";
import { Sign } from "./sign";

/** Adam's question about the pictures, with a yes for all of them or a wish for some. */
export function ApprovePictures({ listingId }: { listingId: string }) {
  const theme = useTheme();
  const { t, format, locale } = useWords();
  const w = t.room.sell.pictures;
  const { circle } = useMe();
  const request = lastRequest(circle, listingId);
  const last = request && lastAnswer(circle, request.id);
  const [notes, setNotes] = useState<Record<string, string>>(last?.notes ?? {});
  const [writing, setWriting] = useState<string>();
  const [changing, setChanging] = useState(false);
  const [large, setLarge] = useState<number>();
  if (!request?.views?.length) return null;
  const asked = new Map(request.pictures.map((p) => [p.id, p]));
  const pictures = request.views.map((v, i) => viewToPicture(v, asked.get(v.id), (locale === "sv" && asked.get(v.id)?.alt) || w.nameless(i + 1), locale));
  // What does not show the home as it is comes first, since that is what the seller answers for.
  const altered = pictures.filter((p) => p.altered);
  const others = pictures.filter((p) => !p.altered);
  const wishes = Object.values(notes).filter((n) => n.trim()).length;
  const terms = w.terms(pictures.length, altered.length);
  const open = !last || changing;
  const one = (p: Picture) => (
    <View key={p.id} style={{ gap: 6 }}>
      <Labelled picture={p} width={960} onOpen={() => setLarge(pictures.indexOf(p))} />
      <Body small soft>
        {p.alt}
      </Body>
      {writing === p.id && open ? (
        <Field autoFocus label={w.note} more={w.noteHint} multiline maxLength={1000} value={notes[p.id] ?? ""} onChangeText={(v) => setNotes({ ...notes, [p.id]: v })} onBlur={() => setWriting(undefined)} />
      ) : (
        <>
          {notes[p.id]?.trim() ? (
            <View style={{ paddingLeft: 12, borderLeftWidth: 1, borderColor: theme.accent }}>
              <Body>{`${w.noted}: ${notes[p.id]}`}</Body>
            </View>
          ) : null}
          {open && <Quiet label={notes[p.id]?.trim() ? w.change : w.wish} more={p.alt} onPress={() => setWriting(p.id)} />}
        </>
      )}
    </View>
  );
  return (
    <View style={{ gap: 20 }}>
      <Display size={32} level={3}>
        {w.title}
      </Display>
      {open && <Body>{w.text}</Body>}
      {last && !changing && (
        <>
          <Body live>{(last.says === "yes" ? w.saidYes : w.saidWishes)(format.date(new Date(last.at)))}</Body>
          <Second label={w.again} onPress={() => setChanging(true)} />
        </>
      )}
      {altered.length > 0 && (
        <View style={{ gap: 20 }}>
          <Display size={24} level={3}>
            {w.altered}
          </Display>
          <Body soft>{w.alteredText}</Body>
          {altered.map(one)}
        </View>
      )}
      {others.length > 0 && (
        <View style={{ gap: 20 }}>
          {altered.length > 0 && (
            <Display size={24} level={3}>
              {w.others}
            </Display>
          )}
          {others.map(one)}
        </View>
      )}
      {open && (
        <Sign
          words={wishes ? w.wishes(wishes) : terms}
          agreed={!wishes}
          buttons={(sign) => (
            <Action
              label={wishes ? w.send : w.yes}
              onPress={sign((name) => {
                const kept = Object.fromEntries(Object.entries(notes).filter(([, n]) => n.trim()));
                pocket.do({ do: "pictures", id: newId(), requestId: request.id, says: wishes ? "changes" : "yes", name, notes: kept, text: wishes ? w.wishes(wishes) : terms, version: `${PICTURES_VERSION} ${locale}` });
                setChanging(false);
              })}
            />
          )}
        />
      )}
      <Gallery pictures={pictures} open={large} onClose={() => setLarge(undefined)} />
    </View>
  );
}
