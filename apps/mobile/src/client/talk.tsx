import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, ScrollView, TextInput, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { addTurn, newId, type TalkTurn } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { AppError, type AiState, type Wrong } from "@/gateway/gateway";
import { Reach, useTop } from "@/screen";
import { useTheme, useWords } from "@/settings";
import { pocket, useHomes, useMe } from "@/state";
import { gutter, measure, type } from "@/theme";
import { Body, Choice, Display, IconButton, Part, Press, Quiet, Second, Sure } from "@/ui";
import { AnswerBlock, Paragraphs, Suggestions } from "./answer";

const LONGEST = 1000;

/** Questions to the portal. Nobody but the one who asks can read them, until they are sent to Adam. */
export function Talk() {
  const theme = useTheme();
  const { k: words, format, locale } = useWords();
  const k = words.ask;
  const homes = useHomes();
  const { circle, person } = useMe();
  const reduced = useReducedMotion();
  const top = useTop(true);
  const { om } = useLocalSearchParams<{ om?: string }>();
  const [talkId, setTalkId] = useState(newId);
  const [here, setHere] = useState(om ?? "");
  const [choosing, setChoosing] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<AiState>();
  const [live, setLive] = useState<{ question: string; text: string; at?: string }>();
  const [error, setError] = useState<{ question: string; code: Wrong }>();
  const [toAdam, setToAdam] = useState<string[]>([]);
  const [sure, setSure] = useState(false);
  const stop = useRef<AbortController>(undefined);
  const pen = useRef<ComponentRef<typeof TextInput>>(null);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const answers = useRef(0);
  const last = useRef(0);

  const talk = circle.talks.find((t) => t.id === talkId);
  const turns = talk?.turns ?? [];
  const others = useMemo(() => circle.talks.filter((t) => t.id !== talkId && t.turns.length).sort((a, b) => b.turns.at(-1)!.at.localeCompare(a.turns.at(-1)!.at)), [circle.talks, talkId]);
  const home = homes.find((h) => h.id === here);

  useEffect(() => void (om && setHere(om)), [om]);
  const aiAt = person?.aiAt;
  // Asked again when the client has changed their mind on the account page.
  useEffect(() => {
    let present = true;
    gateway.askState().then(
      (s) => present && setState(s),
      () => present && setState("off"),
    );
    return () => void (present = false);
  }, [aiAt]);
  useEffect(() => () => stop.current?.abort(), []);

  const ask = useCallback(
    async (question: string, about?: string) => {
      const said = question.trim().slice(0, LONGEST);
      if (!said) return pen.current?.focus();
      stop.current?.abort();
      const now = (stop.current = new AbortController());
      setText("");
      setError(undefined);
      setChoosing(false);
      setLive({ question: said, text: "" });
      setTimeout(() => page.current?.scrollTo({ y: Math.max(0, answers.current + last.current - 24), animated: !reduced }), 60);
      try {
        if (!(await pocket.agreed())) throw new AppError("network");
        const done = await gateway.ask(
          { talkId, question: said, locale, ...(about ? { here: about } : {}) },
          (e) => {
            if (now.signal.aborted) return;
            if (e.type === "looking") setLive((l) => l && { ...l, at: e.at });
            if (e.type === "text") setLive((l) => l && { ...l, text: l.text + e.text });
          },
          now.signal,
        );
        if (now.signal.aborted) return;
        await pocket.answered((c) => (c.people[0] && !c.talks.some((t) => t.id === talkId && t.turns.some((x) => x.id === done.turn.id)) ? addTurn(c, c.people[0].id, talkId, done.turn) : c));
        setState(done.state);
        setLive(undefined);
      } catch (e) {
        if (now.signal.aborted) return;
        setLive(undefined);
        setError({ question: said, code: e instanceof AppError ? e.code : "network" });
      }
    },
    [talkId, locale, reduced],
  );
  const again = (question: string) => void ask(question, here || undefined);
  const allow = (yes: boolean) => {
    if (yes) pocket.do({ do: "ai", yes });
    setState(yes ? "on" : "off");
  };
  const begin = (next: string) => {
    stop.current?.abort();
    setTalkId(next);
    setLive(undefined);
    setError(undefined);
    setSure(false);
    page.current?.scrollTo({ y: 0, animated: false });
  };
  const adam = (turn: TalkTurn) => () => {
    const about = turn.answer.listingId ?? (here || undefined);
    pocket.do({ do: "ask", id: newId(), kind: "question", text: turn.question, ...(about ? { listingId: about } : {}) });
    setToAdam((all) => [...all, turn.id]);
  };
  const quiet = !turns.length && !live && !error;
  const note = state === "spent" ? k.talk.spent : state === "enough" ? k.talk.withdrawn : undefined;
  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: theme.ground }}>
      <ScrollView ref={page} style={{ flex: 1 }} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ gap: 32, paddingTop: top + 12, paddingBottom: 32 }}>
        <Reach />
        <Part gap={12}>
          <Display size={quiet ? 44 : 30} level={1}>
            {k.title}
          </Display>
          {/* Always said, and always first: this is a machine, and it is not Adam. */}
          <Body soft={!quiet}>{state === undefined || state === "on" || state === "no-consent" ? k.who : k.whoSources}</Body>
          {note && <Body soft>{note}</Body>}
        </Part>
        {state === "no-consent" && (
          <Part>
            <View style={{ gap: 12, padding: 20, borderWidth: 1, borderColor: theme.accent }}>
              <Display size={28}>{k.consent.title}</Display>
              <Body>{k.consent.text}</Body>
              <Second label={k.consent.yes} onPress={() => allow(true)} />
              <Quiet label={k.consent.no} onPress={() => allow(false)} />
            </View>
          </Part>
        )}
        {!quiet && (
          <View onLayout={(e) => void (answers.current = e.nativeEvent.layout.y)}>
            <Part gap={32}>
              {turns.map((t) => (
                <AnswerBlock key={t.id} question={t.question} answer={t.answer} homes={homes} onAsk={again} onAdam={adam(t)} sent={toAdam.includes(t.id)} />
              ))}
              <View accessibilityLiveRegion="polite" onLayout={(e) => void (last.current = e.nativeEvent.layout.y)}>
                {live && (
                  <View style={{ gap: 16, minHeight: 280 }}>
                    <Display size={28}>{live.question}</Display>
                    {live.text ? <Paragraphs text={live.text} /> : <Body soft>{(live.at && k.lookingAt[live.at]) || k.looking}</Body>}
                  </View>
                )}
                {error && (
                  <View style={{ gap: 16 }}>
                    <Display size={28}>{error.question}</Display>
                    <Body alert>{error.code === "wait" ? k.wait : k.failed}</Body>
                    <Second label={k.again} onPress={() => again(error.question)} />
                  </View>
                )}
              </View>
            </Part>
          </View>
        )}
        {quiet && state !== undefined && (
          <Part title={k.start} size={28} gap={4}>
            <Suggestions questions={k.starters(home?.address)} onAsk={again} />
          </Part>
        )}
        {talk && !live && (
          <Part gap={12}>
            <Body small soft>
              {talk.sharedAt ? k.talk.shared(format.date(new Date(talk.sharedAt))) : k.talk.private}
            </Body>
            {(!talk.sharedAt || talk.turns.at(-1)!.at > talk.sharedAt) && <Second label={k.talk.share} onPress={() => pocket.do({ do: "ask", id: newId(), kind: "question", text: talk.turns.at(-1)!.question, talkId, ...(talk.listingId ? { listingId: talk.listingId } : {}) })} />}
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
              <Quiet label={k.talk.new} onPress={() => begin(newId())} />
              {!sure && <Quiet label={k.talk.remove} onPress={() => setSure(true)} />}
            </View>
            {sure && (
              <Sure
                text={k.talk.sure}
                yes={k.talk.yes}
                no={k.talk.no}
                onNo={() => setSure(false)}
                onYes={() => {
                  pocket.do({ do: "forget-talk", id: talkId });
                  begin(newId());
                }}
              />
            )}
          </Part>
        )}
        {others.length > 0 && !live && (
          <Part title={k.talk.old} size={28} gap={4}>
            {others.slice(0, 12).map((t) => (
              <Press key={t.id} wide accessibilityLabel={`${k.talk.open}: ${t.turns[0]!.question}`} onPress={() => begin(t.id)} style={{ gap: 2, paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.line }}>
                <Body>{t.turns[0]!.question}</Body>
                <Body small soft>
                  {format.date(new Date(t.turns.at(-1)!.at))}
                </Body>
              </Press>
            ))}
          </Part>
        )}
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderColor: theme.line, backgroundColor: theme.ground, paddingHorizontal: gutter, paddingVertical: 8, gap: 4 }}>
        <View style={{ width: "100%", maxWidth: measure, alignSelf: "center", gap: 4 }}>
          {homes.length > 0 &&
            (choosing ? (
              <View style={{ paddingVertical: 8 }}>
                <Choice
                  label={k.about}
                  value={here}
                  onChange={(v) => {
                    setHere(v);
                    setChoosing(false);
                  }}
                  options={[{ value: "", label: k.aboutNone }, ...homes.map((h) => ({ value: h.id, label: h.address }))]}
                />
              </View>
            ) : (
              <Quiet icon="home" label={home?.address ?? k.aboutNone} more={k.about} onPress={() => setChoosing(true)} />
            ))}
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
            <TextInput
              ref={pen}
              value={text}
              onChangeText={setText}
              maxLength={LONGEST}
              multiline
              accessibilityLabel={k.label}
              placeholder={k.hint}
              placeholderTextColor={theme.inkSoft}
              submitBehavior="blurAndSubmit"
              returnKeyType="send"
              onSubmitEditing={() => again(text)}
              style={{ flex: 1, minHeight: 48, maxHeight: 140, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: theme.inkSoft, backgroundColor: theme.raised, color: theme.ink, fontFamily: type.text, fontSize: 17 }}
            />
            {live ? (
              <IconButton
                name="stop"
                label={k.stop}
                style={{ borderWidth: 1, borderColor: theme.ink }}
                onPress={() => {
                  stop.current?.abort();
                  setText(live.question);
                  setLive(undefined);
                }}
              />
            ) : (
              <IconButton name="send" label={k.send} color={theme.onAction} style={{ backgroundColor: theme.action }} onPress={() => again(text)} />
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
