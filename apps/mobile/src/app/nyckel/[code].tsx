import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { validateLead, type Guest, type LeadErrors } from "@ljuset/domain";
import { gateway } from "@/gateway";
import type { KeyPage, KeyResult } from "@/gateway/gateway";
import { Photo } from "@/pictures";
import { Night, useTheme, useWords } from "@/settings";
import { pocket } from "@/state";
import { gutter, measure } from "@/theme";
import { Action, Body, Check, Display, Field, Loading, Quiet, WhiteClock } from "@/ui";

const firstName = (name: string) => name.trim().split(/\s+/)[0]!;
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export default function KeyScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <Night>
      <WhiteClock />
      <Hall key={code} code={code} />
    </Night>
  );
}

/** The first thing a client meets: a dark hall, and a door left ajar with the light on inside. */
function Hall({ code }: { code: string }) {
  const t = useTheme();
  const { t: c, locale, a } = useWords();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const [page, setPage] = useState<KeyPage>();
  const [stopped, setStopped] = useState<KeyResult | "network" | "staff">();
  const [state, setState] = useState<"ajar" | "asking" | "open">("ajar");
  const [failed, setFailed] = useState(false);
  const k = c.key;

  useEffect(() => {
    let present = true;
    gateway.look(code, locale).then(
      (p) => {
        if (!present) return;
        setPage(p);
        if (p.door !== "open" && p.door !== "ask-name") setStopped(p.door);
      },
      () => present && setStopped("network"),
    );
    return () => void (present = false);
  }, [code, locale]);

  async function open(guest?: Guest) {
    setState("asking");
    setFailed(false);
    const result = await pocket.useKey(code, guest).catch(() => undefined);
    if (!result || result.status === "ask-name") {
      setState("ajar");
      return setFailed(true);
    }
    if (result.status !== "open") return setStopped(result.status);
    if (result.staff) return setStopped("staff");
    setState("open");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // The door swings while the room is made ready. Nobody waits for it.
    if (!reduced) await wait(page?.kind === "viewing" ? 420 : 900);
    router.dismissAll();
    if (page?.home) router.replace({ pathname: "/bostader/[slug]", params: { slug: page.home.slug } });
    else router.replace(page?.opens ? "/presentation" : "/mitt-rum");
  }

  if (stopped) {
    const words = stopped === "network" ? { title: c.key.failed, text: "" } : stopped === "staff" ? a.account.studio : k.stopped[stopped as keyof typeof k.stopped];
    return (
      <View style={{ flex: 1, justifyContent: "flex-end", gap: 16, padding: gutter, paddingBottom: insets.bottom + 48, backgroundColor: t.ground }}>
        <Display size={stopped === "network" ? 32 : 44} level={1}>
          {words.title}
        </Display>
        {words.text ? <Body lead>{words.text}</Body> : null}
        {stopped !== "staff" && <Action label={k.signInLink} onPress={() => router.replace("/logga-in")} />}
        <Quiet label={a.scan.close} onPress={() => router.replace("/")} />
      </View>
    );
  }
  if (!page) return <View style={{ flex: 1, backgroundColor: t.ground }}><Loading /></View>;
  const viewing = page.kind === "viewing";
  const first = page.name && firstName(page.name);
  const wide = state === "open" ? width : width * 0.36;
  return (
    <KeyboardAvoidingView behavior={process.env.EXPO_OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.ground }}>
      {page.behind && (
        // The light from inside falls through the gap, and fills the hall when the door opens. Moved, never resized: the picture lies still behind the wall.
        <View pointerEvents="none" style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, overflow: "hidden" }}>
          <Photo picture={page.behind.picture} width={1600} focus={page.behind.focus} decorative style={{ aspectRatio: undefined, width, height }} />
          <Animated.View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width, backgroundColor: t.ground, transform: [{ translateX: -wide }], transitionProperty: "transform", transitionDuration: reduced ? 0 : 900, transitionTimingFunction: cubicBezier(0.77, 0, 0.175, 1) }} />
        </View>
      )}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end", paddingTop: insets.top + 160 }}>
        <Animated.View style={{ gap: 16, padding: gutter, paddingTop: 28, paddingBottom: insets.bottom + 40, backgroundColor: `${t.ground}F2`, width: "100%", maxWidth: measure, opacity: state === "open" ? 0 : 1, transitionProperty: "opacity", transitionDuration: 260 }}>
          <Display size={44} level={1}>
            {viewing ? k.viewing.title(page.home?.address ?? "") : page.kind === "signin" ? k.signIn(first ?? "") : k.title(first ?? "")}
          </Display>
          {page.greeting ? (
            <View style={{ paddingLeft: 16, borderLeftWidth: 1, borderColor: t.accent, gap: 4 }}>
              <Body lead>{page.greeting}</Body>
              <Body soft>{k.from}</Body>
            </View>
          ) : (
            <Body lead>{viewing ? (first ? k.viewing.back(first) : k.viewing.text) : page.kind === "signin" ? k.signInText : page.opens ? k.presentation : k.text}</Body>
          )}
          {viewing && !first ? <CheckIn busy={state !== "ajar"} onEnter={(g) => void open(g)} /> : <Action label={viewing ? k.viewing.enter : k.open} busy={state === "asking"} disabled={state !== "ajar"} onPress={() => void open()} />}
          {failed && <Body alert>{k.failed}</Body>}
          {!viewing && page.kind === "personal" && (
            <Body small soft>
              {k.personal}
            </Body>
          )}
          {viewing && (
            <Body small soft>
              {k.viewing.note}
            </Body>
          )}
          {viewing && !first && <Quiet label={`${k.viewing.known} ${k.viewing.knownLink}`} onPress={() => router.replace("/logga-in")} />}
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Two fields that the phone fills in by itself, and one button. */
function CheckIn({ busy, onEnter }: { busy: boolean; onEnter: (guest: Guest) => void }) {
  const { t, say, locale } = useWords();
  const [told, setTold] = useState({ name: "", contact: "", marketing: false });
  const [errors, setErrors] = useState<LeadErrors>({});
  const name = useRef<ComponentRef<typeof TextInput>>(null);
  const contact = useRef<ComponentRef<typeof TextInput>>(null);
  const send = () => {
    const found = validateLead(told);
    setErrors(found);
    if (found.name) name.current?.focus();
    else if (found.contact) contact.current?.focus();
    else onEnter({ name: told.name.trim(), contact: told.contact.trim(), language: locale, marketing: told.marketing });
  };
  return (
    <View style={{ gap: 16 }}>
      <Field ref={name} label={say.form.name} value={told.name} error={errors.name && say.form.errors.name[errors.name]} autoComplete="name" textContentType="name" autoCapitalize="words" returnKeyType="next" onSubmitEditing={() => contact.current?.focus()} onChangeText={(v) => (setTold({ ...told, name: v }), setErrors({ ...errors, name: undefined }))} />
      <Field ref={contact} label={say.form.contact} value={told.contact} error={errors.contact && say.form.errors.contact[errors.contact]} autoComplete="tel" textContentType="telephoneNumber" autoCapitalize="none" returnKeyType="go" onSubmitEditing={send} onChangeText={(v) => (setTold({ ...told, contact: v }), setErrors({ ...errors, contact: undefined }))} />
      <Check label={say.form.marketing} note={t.account.marketingText} value={told.marketing} onChange={(marketing) => setTold({ ...told, marketing })} />
      <Action label={t.key.viewing.enter} busy={busy} onPress={send} />
    </View>
  );
}
