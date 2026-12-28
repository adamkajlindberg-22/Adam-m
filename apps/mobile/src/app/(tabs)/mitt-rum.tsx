import { Link, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, type ComponentRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { saleTodos, type Home, type Voice } from "@ljuset/domain";
import { firstName } from "@ljuset/i18n/client";
import { AskNotices } from "@/client/ask-notices";
import { Door } from "@/client/door";
import { Questions } from "@/client/questions";
import { Tip } from "@/client/tip";
import { visitsOf, VisitLine } from "@/client/visits";
import { VoicePlayer } from "@/client/voice";
import { Wishes } from "@/client/wishes";
import { placeOf } from "@/homes/home-card";
import { Altered, Photo } from "@/pictures";
import { Screen } from "@/screen";
import { useTheme, useWords } from "@/settings";
import { useHomes, useApp, useMe, useNow } from "@/state";
import { gutter } from "@/theme";
import { Action, Area, Body, Display, Part, Quiet, Second } from "@/ui";

export default function Room() {
  const { person } = useMe();
  return person ? <Mine key={person.id} /> : <Door />;
}

/** One client's own room: what Adam has chosen, what he says about it, and everything the client has going with him. */
function Mine() {
  const theme = useTheme();
  const { t, w } = useWords();
  const { portal } = useApp();
  const homes = useHomes();
  const { circle, person } = useMe();
  const now = useNow();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef<Record<string, number>>({});
  // A notice about an answer or a new time leads to the very place where it stands.
  const { "#": hash } = useLocalSearchParams<{ "#"?: string }>();
  useEffect(() => {
    if (!hash) return;
    const timer = setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, (tops.current[hash] ?? 0) - 80), animated: false }), 300);
    return () => clearTimeout(timer);
  }, [hash]);
  const at = (id: string) => ({ onLayout: (e: { nativeEvent: { layout: { y: number } } }) => void (tops.current[id] = e.nativeEvent.layout.y) });

  const me = person!;
  const room = circle.rooms[0];
  const chosen = (room?.homes ?? []).flatMap((r) => {
    const home = homes.find((h) => h.id === r.id);
    return home ? [{ ...r, home }] : [];
  });
  const sells = homes.filter((h) => me.homes.some((x) => x.id === h.id && x.as === "seller"));
  const early = homes.filter((h) => h.early && !chosen.some((c) => c.home.id === h.id) && !sells.includes(h));
  const visits = visitsOf(circle, homes, now);
  const greeting = room?.greeting?.trim();
  // Someone who only sells, or has been given a presentation, is not looking for a home.
  const looks = me.roles.some((r) => r === "member" || r === "viewing");
  const presented = [...circle.intakes].sort((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))[0];
  return (
    <Screen tab refresh ref={scroll}>
      <Part gap={16}>
        <Display size={56} level={1}>
          {t.room.title(firstName(me.name))}
        </Display>
        {greeting ? (
          <View style={{ flexDirection: "row", gap: 16 }}>
            {portal?.agent?.portrait && <Photo picture={portal.agent.portrait} width={320} decorative style={{ width: 72, aspectRatio: 4 / 5 }} />}
            <View style={{ flex: 1, gap: 4, paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent }}>
              <Body lead>{greeting}</Body>
              <Body soft>{t.key.from}</Body>
            </View>
          </View>
        ) : (
          <Body lead>{t.room.welcome}</Body>
        )}
        <AskNotices />
      </Part>

      {sells.map((h) => {
        const waits = saleTodos(circle, h.id).length;
        return (
          <View key={h.id} style={{ gap: 16 }}>
            <Photo picture={h.hero} width={1200} focus={h.heroFocus} decorative style={{ aspectRatio: 3 / 2 }} />
            <Part gap={8}>
              <Display>{w.room.sale.title}</Display>
              <Body>{h.address}</Body>
              <Body lead>{w.room.sale.waits(waits)}</Body>
              <View style={{ paddingTop: 8 }}>
                <Action label={w.room.sale.open} onPress={() => router.push({ pathname: "/forsaljning", params: { hem: h.id } })} />
              </View>
            </Part>
          </View>
        );
      })}

      {presented && (
        <Part gap={12} title={w.room.presentation.title}>
          <Body lead>{w.room.presentation.text(presented.address)}</Body>
          <Action label={w.room.presentation.open} onPress={() => router.push("/presentation")} />
        </Part>
      )}

      {(chosen.length > 0 || early.length > 0) && (
        <View style={{ gap: 40 }}>
          <Part title={t.room.chosen} />
          {chosen.map((c) => (
            <Chosen key={c.home.id} home={c.home} comment={c.comment} voice={c.voice} />
          ))}
          {early.map((h) => (
            <Chosen key={h.id} home={h} />
          ))}
        </View>
      )}
      {!chosen.length && !early.length && looks && (
        <Part title={t.room.chosen}>
          <Body lead>{t.room.chosenNone}</Body>
          <Quiet label={t.room.homes} accessibilityRole="link" onPress={() => router.navigate("/")} />
        </Part>
      )}

      {(looks || visits.length > 0) && (
        <View {...at("visningar")}>
          <Part title={t.room.viewings} gap={4}>
            {visits.length ? visits.map((v) => <VisitLine key={v.visit.id} {...v} />) : <Body soft>{t.room.viewingsNone}</Body>}
          </Part>
        </View>
      )}
      {looks && (
        <Part>
          <Wishes homes={homes} />
        </Part>
      )}
      <View {...at("fragor")}>
        <Part>
          <Questions homes={homes} />
        </Part>
      </View>
      {(circle.books.length > 0 || me.roles.some((r) => r !== "viewing")) && (
        <Part title={w.room.book.title}>
          <Body>{circle.books.length ? circle.books.map((b) => b.address).join(", ") : w.room.book.text}</Body>
          <Second label={circle.books.length ? w.room.book.open : w.room.book.start} onPress={() => router.push("/vardeboken")} />
        </Part>
      )}
      <Part>
        <Tip />
      </Part>
    </Screen>
  );
}

function Chosen({ home: h, comment, voice }: { home: Home; comment?: string; voice?: Voice }) {
  const theme = useTheme();
  const { say, format, t } = useWords();
  return (
    <View style={{ gap: 12 }}>
      <Link href={{ pathname: "/bostader/[slug]", params: { slug: h.slug } }} asChild>
        <Pressable accessibilityRole="link" accessibilityLabel={t.room.see(h.address)} style={{ gap: 12 }}>
          <Link.AppleZoom>
            <Photo picture={h.hero} width={1200} focus={h.heroFocus} decorative style={{ aspectRatio: 4 / 3 }} />
          </Link.AppleZoom>
          <View style={{ paddingHorizontal: gutter, gap: 4 }}>
            {h.early ? <Body strong>{say.home.early.title(format.date(new Date(h.early)))}</Body> : null}
            <Display size={36} level={3}>
              {h.address}
            </Display>
            <Body soft>{placeOf(h)}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20 }}>
              {!!h.price && <Body strong>{format.money(h.price)}</Body>}
              {!!h.roomCount && <Body>{say.facts.roomCount(format.decimal(h.roomCount))}</Body>}
              {!!h.livingArea && <Area value={h.livingArea} />}
            </View>
          </View>
        </Pressable>
      </Link>
      <Altered picture={h.hero} style={{ position: "absolute", top: 0, left: 0, right: 0 }} />
      {(comment || voice) && (
        <View style={{ marginHorizontal: gutter, paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent, gap: 12 }}>
          {comment ? <Body lead>{comment}</Body> : null}
          {voice && <VoicePlayer voice={voice} />}
        </View>
      )}
    </View>
  );
}
