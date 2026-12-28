import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Linking, View, type ScrollView } from "react-native";
import { BOOLI_PROFILE, type Home, type Intake } from "@ljuset/domain";
import { nearHome } from "@ljuset/domain/areas";
import { firstName } from "@ljuset/i18n/client";
import { Door } from "@/client/door";
import { Questions } from "@/client/questions";
import { VoicePlayer } from "@/client/voice";
import { SunPath } from "@/homes/sun-path";
import { Labelled, ownSource, Photo } from "@/pictures";
import { Screen } from "@/screen";
import { Night, useTheme, useWords } from "@/settings";
import { pocket, useApp, useHomes, useMe, useNow } from "@/state";
import { Area, Body, Dark, Display, Notice, Part, Press, Quiet, Row, Second } from "@/ui";

/** The presentation Adam has made for whoever is signed in, with a way to ask him something. */
export default function PresentationPage() {
  const { t, w } = useWords();
  const p = w.presentation;
  const { person, circle } = useMe();
  const homes = useHomes();
  const [picked, setPicked] = useState<string>();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const all = [...circle.intakes].sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""));
  const intake = all.find((i) => i.id === picked) ?? all[0];
  const first = intake && !intake.openedAt ? intake.id : undefined;
  // Adam sees that it has been opened, and nothing about what was read or for how long.
  useEffect(() => void (first && pocket.do({ do: "opened", id: first })), [first]);
  if (!person) return <Door title={p.title} text={t.signIn.needed} />;
  if (!intake)
    return (
      <Screen refresh>
        <Notice title={p.title} text={w.sale.nothing} />
      </Screen>
    );
  return (
    <Screen refresh ref={scroll}>
      <Shown key={intake.id} intake={intake} name={person.name} example={homes.find((h) => h.id === intake.example)} />
      <Part>
        <Body lead>{p.nextText}</Body>
        <Questions homes={homes} about="" title={p.next} />
      </Part>
      {!circle.books.length && (
        <Part title={w.room.book.title}>
          <Body lead>{p.book}</Body>
          <Second label={w.room.book.start} onPress={() => router.push("/vardeboken")} />
        </Part>
      )}
      {all.length > 1 && (
        <Part title={p.others} gap={4}>
          {all
            .filter((i) => i !== intake)
            .map((i) => (
              <Quiet
                key={i.id}
                label={i.address}
                onPress={() => {
                  setPicked(i.id);
                  scroll.current?.scrollTo({ y: 0, animated: false });
                }}
              />
            ))}
        </Part>
      )}
    </Screen>
  );
}

/** What Adam would do with this very home. It is made without a photographer, so what it shows is light, place and plan. */
function Shown({ intake: i, name, example }: { intake: Intake; name: string; example?: Home }) {
  const theme = useTheme();
  const { t, w: all, say, format } = useWords();
  const w = all.presentation;
  const { portal } = useApp();
  const now = useNow();
  const has = (part: Intake["without"][number]) => !i.without.includes(part);
  const agent = portal?.agent;
  const quotes = has("reviews") ? (agent?.quotes ?? []).filter((q) => i.quotes.includes(q.id)) : [];
  const meeting = i.meeting && new Date(i.meeting) > now ? new Date(i.meeting) : undefined;
  const near = has("place") && i.position ? nearHome(i.position) : undefined;
  const yes = (v?: boolean) => (v === undefined ? undefined : v ? w.facts.yes : w.facts.no);
  const facts = i.rooms || i.livingArea || i.floor !== undefined || i.builtYear || i.elevator !== undefined || i.outdoor !== undefined;
  // Many write the town in the address, and then it is not said twice.
  const area = i.area && !i.address.toLocaleLowerCase("sv").includes(say.agentPage.areaNames[i.area].toLocaleLowerCase("sv")) ? `, ${say.agentPage.areaNames[i.area]}` : "";
  const booli = <Quiet label={w.booli} accessibilityRole="link" onPress={() => void Linking.openURL(BOOLI_PROFILE)} />;
  return (
    <>
      <Part gap={16}>
        <Display size={52} level={1}>
          {w.opening(firstName(name))}
        </Display>
        <Body lead>{`${i.address}${area}`}</Body>
        {meeting && <Body strong>{w.meeting(format.day(meeting), format.time(meeting))}</Body>}
      </Part>

      {(i.greeting || i.voice) && (
        <Part>
          <View style={{ flexDirection: "row", gap: 16 }}>
            {agent?.portrait && <Photo picture={agent.portrait} width={480} decorative style={{ width: 96, aspectRatio: 4 / 5 }} />}
            <View style={{ flex: 1, gap: 12, paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent }}>
              {i.greeting ? <Body lead>{i.greeting}</Body> : null}
              {i.voice && <VoicePlayer voice={i.voice} />}
              <Body soft>{w.from}</Body>
              {/* Without a quote anyone has agreed to, the reviews are where they were written. */}
              {has("reviews") && !quotes.length && booli}
            </View>
          </View>
        </Part>
      )}

      {near && (
        <Part title={w.place} gap={20}>
          {(["stations", "schools"] as const).map(
            (kind) =>
              near[kind].length > 0 && (
                <View key={kind}>
                  <Display size={24} level={3}>
                    {all.nearest[kind]}
                  </Display>
                  {near[kind].map((x) => (
                    <Row key={x.name} label={x.name}>
                      {all.nearest.km(format.decimal(Math.max(0.1, x.km)))}
                    </Row>
                  ))}
                </View>
              ),
          )}
          <Body small soft>
            {all.nearest.note}
          </Body>
        </Part>
      )}

      {has("light") && i.position && (
        <Night>
          <Dark>
            <Display size={40}>{w.light}</Display>
            <Body lead>{w.lightText}</Body>
            <SunPath position={i.position} now={now} />
          </Dark>
        </Night>
      )}

      {(facts || i.plan) && (
        <Part title={w.plan}>
          {/* A plan is drawn on white, and stays so in the dark. */}
          {i.plan && <Image source={ownSource(i.plan.file)} accessible accessibilityLabel={w.planAlt(i.address)} alt={w.planAlt(i.address)} contentFit="contain" style={{ width: "100%", aspectRatio: i.plan.width / i.plan.height, backgroundColor: "#fff" }} />}
          <View>
            <Row label={say.facts.rooms}>{i.rooms && format.decimal(i.rooms)}</Row>
            <Row label={say.facts.area}>{i.livingArea ? <Area value={i.livingArea} /> : undefined}</Row>
            <Row label={w.facts.floor}>{i.floor === undefined ? undefined : format.decimal(i.floor)}</Row>
            <Row label={w.facts.built}>{i.builtYear && String(i.builtYear)}</Row>
            <Row label={w.facts.elevator}>{yes(i.elevator)}</Row>
            <Row label={w.facts.outdoor}>{yes(i.outdoor)}</Row>
          </View>
        </Part>
      )}

      {i.ideas.length > 0 && (
        <View style={{ gap: 24 }}>
          <Part title={w.ideas} />
          {i.ideas.map((idea, n) => (
            <View key={idea.id} style={{ gap: 12 }}>
              {idea.shown ? <Labelled picture={idea.shown.picture} width={1200} /> : idea.own && <Image source={ownSource(idea.own.file)} accessible accessibilityLabel={idea.words || w.idea(n + 1)} alt={idea.words || w.idea(n + 1)} contentFit="cover" style={{ width: "100%", aspectRatio: idea.own.width / idea.own.height }} />}
              {(idea.words || idea.shown) && (
                <Part gap={4}>
                  {idea.words ? <Body>{idea.words}</Body> : null}
                  {idea.shown && (
                    <Body small soft>
                      {w.shownAt(idea.shown.address)}
                    </Body>
                  )}
                </Part>
              )}
            </View>
          ))}
        </View>
      )}

      {has("buyers") && i.buyers !== undefined && (
        <Night>
          <Dark>
            <Display size={36}>{i.buyers ? all.queue.count(format.number(i.buyers), i.buyers === 1) : all.queue.none}</Display>
            <Body small soft>
              {all.queue.how}
            </Body>
          </Dark>
        </Night>
      )}

      {i.steps.length > 0 && (
        <Part title={w.way} gap={0}>
          {i.steps.map((s, n) => (
            <View key={n} style={{ flexDirection: "row", gap: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: theme.line }}>
              <Display size={26} level={3} style={{ width: 28 }}>
                {n + 1}
              </Display>
              <View style={{ flex: 1 }}>
                <Body>{s.what}</Body>
                {s.when ? (
                  <Body small soft>
                    {s.when}
                  </Body>
                ) : null}
              </View>
            </View>
          ))}
        </Part>
      )}

      {quotes.length > 0 && (
        <Part title={w.reviews} gap={24}>
          {quotes.map((q) => (
            <View key={q.id} style={{ gap: 6, paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent }}>
              <Body lead>{q.text}</Body>
              <Body small soft>
                {q.author}
              </Body>
            </View>
          ))}
          {booli}
        </Part>
      )}

      {example && (
        <View style={{ gap: 16 }}>
          <Part title={w.example} />
          <Press wide accessibilityRole="link" accessibilityLabel={w.exampleGo(example.address)} onPress={() => router.push({ pathname: "/bostader/[slug]", params: { slug: example.slug } })}>
            <Photo picture={example.hero} width={1200} focus={example.heroFocus} decorative style={{ aspectRatio: 4 / 3 }} />
            <Part style={{ paddingTop: 12 }}>
              <Body strong>{w.exampleGo(example.address)}</Body>
            </Part>
          </Press>
        </View>
      )}
    </>
  );
}
