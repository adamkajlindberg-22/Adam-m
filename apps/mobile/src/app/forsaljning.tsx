import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Linking, View } from "react-native";
import { lastAnswer, lastConsent, lastRequest, lastTextAnswer, lastTextRequest, saleStory, saleTodos, type Home } from "@ljuset/domain";
import { Door } from "@/client/door";
import { Questions } from "@/client/questions";
import { Labelled } from "@/pictures";
import { Screen } from "@/screen";
import { useWords } from "@/settings";
import { ApprovePictures } from "@/selling/approve-pictures";
import { ApprovePreview } from "@/selling/approve-preview";
import { ApproveText } from "@/selling/approve-text";
import { noon } from "@/selling/book-form";
import { Interest, Timeline } from "@/selling/timeline";
import { pocket, useHomes, useMe, useNow } from "@/state";
import { Body, Check, Choice, Display, Notice, Part, Quiet } from "@/ui";

/** The seller's control room: what waits for them, what has happened, and how large the interest is. */
export default function Sale() {
  const { t, w: all } = useWords();
  const w = all.sale;
  const { person, circle } = useMe();
  const homes = useHomes().filter((h) => person?.homes.some((x) => x.id === h.id && x.as === "seller"));
  const { hem } = useLocalSearchParams<{ hem?: string }>();
  // The home chosen in the room, or else the one where most is waiting.
  const [picked, setPicked] = useState(() => hem ?? [...homes].sort((a, b) => saleTodos(circle, b.id).length - saleTodos(circle, a.id).length)[0]?.id);
  if (!person) return <Door title={w.title} text={t.signIn.needed} />;
  const home = homes.find((h) => h.id === picked) ?? homes[0];
  if (!home)
    return (
      <Screen refresh>
        <Notice title={w.title} text={w.nothing} />
      </Screen>
    );
  return <Open key={home.id} home={home} homes={homes} onPick={setPicked} />;
}

const KINDS = ["pictures", "text", "consent"] as const;
function Open({ home, homes, onPick }: { home: Home; homes: Home[]; onPick: (id: string) => void }) {
  const { t, w: all, say, format } = useWords();
  const w = all.sale;
  const { circle } = useMe();
  const now = useNow().toISOString();
  const id = home.id;
  const todos = saleTodos(circle, id);
  // What waited when the page was opened stays where it is once it has been answered, so that the thank you is seen where it was given.
  const [came] = useState(() => todos.map((x) => x.kind));
  const first = KINDS.filter((k) => came.includes(k) || todos.some((x) => x.kind === k));
  const pictures = lastRequest(circle, id);
  const words = lastTextRequest(circle, id);
  const story = saleStory(circle, id, home.viewings, now);
  const has = { pictures: !!pictures && !!lastAnswer(circle, pictures.id), text: !!words && !!lastTextAnswer(circle, words.id), consent: !!lastConsent(circle, id) };
  const answered = KINDS.filter((k) => has[k] && !first.includes(k));
  const approval = { pictures: <ApprovePictures key={`p-${pictures?.id}`} listingId={id} />, text: <ApproveText key={`t-${words?.id}`} listingId={id} />, consent: <ApprovePreview key="c" listingId={id} /> };
  return (
    <Screen refresh>
      <Part gap={12}>
        <Display size={52} level={1}>
          {home.address}
        </Display>
        {homes.length > 1 && <Choice label={t.room.about} value={id} onChange={onPick} options={homes.map((h) => ({ value: h.id, label: h.address }))} />}
        <Body lead>{home.early !== undefined ? say.home.early.own : say.status[home.status]}</Body>
        <Quiet label={w.page} accessibilityRole="link" onPress={() => router.push({ pathname: "/bostader/[slug]", params: { slug: home.slug } })} />
      </Part>
      <Labelled picture={home.hero} width={1200} focus={home.heroFocus} style={{ aspectRatio: 3 / 2 }} />

      <Part title={w.todo}>
        {!todos.length && <Body lead>{w.nothing}</Body>}
        {todos.map(
          (x) =>
            x.kind === "step" && (
              <Check
                key={x.step.id}
                label={x.step.what}
                note={x.step.on && w.by(format.date(noon(x.step.on)))}
                value={false}
                onChange={() => {
                  void Haptics.selectionAsync();
                  pocket.do({ do: "step", id: x.step.id, done: true });
                }}
              />
            ),
        )}
      </Part>
      {first.map((k) => (
        <Part key={k}>{approval[k]}</Part>
      ))}

      <Interest numbers={circle.sales.find((s) => s.id === id)} />
      <Timeline {...story} />

      {answered.length > 0 && (
        <Part title={w.approvals} gap={40}>
          {answered.map((k) => approval[k])}
        </Part>
      )}

      <Part title={w.documents} gap={8}>
        {!home.documents.length && <Body soft>{w.documentsNone}</Body>}
        {home.documents.map((d) => (
          <View key={d.id}>
            <Quiet icon="file" label={d.name} accessibilityRole="link" onPress={() => void Linking.openURL(d.url)} />
            {d.changedAt && (
              <Body small soft style={{ paddingLeft: 28 }}>
                {format.date(new Date(d.changedAt))}
              </Body>
            )}
          </View>
        ))}
      </Part>
      <Part>
        <Questions homes={[home]} about={id} title={w.ask} />
      </Part>
    </Screen>
  );
}
