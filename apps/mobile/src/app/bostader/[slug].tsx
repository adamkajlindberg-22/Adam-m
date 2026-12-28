import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Linking, ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { cubicBezier, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Home, Picture } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { ContactBar } from "@/homes/contact-bar";
import { Association, hasHouse, hasPlace, House, Place } from "@/homes/house";
import { Long } from "@/homes/long";
import { Money } from "@/homes/money";
import { Plan, RoomPictures } from "@/homes/rooms";
import { SaveButton } from "@/homes/save-button";
import { Viewing } from "@/homes/viewing";
import { Altered, Gallery, Photo } from "@/pictures";
import { Pull, Reach } from "@/screen";
import { Night, useTheme, useWords } from "@/settings";
import { useApp, useMe, useNow } from "@/state";
import { gutter } from "@/theme";
import { Action, Area, Body, Dark, Display, Loading, Notice, Part, Press, Quiet, Row, Second, WhiteClock } from "@/ui";

export default function HomePage() {
  const t = useTheme();
  const { say } = useWords();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { portal, online } = useApp();
  const h = portal?.homes.find((x) => x.slug === slug);
  if (h) return <Whole key={h.id} home={h} />;
  return (
    <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: t.ground }}>
      <Stack.Screen options={{ headerTintColor: t.ink }} />
      {!portal && online === undefined ? (
        <Loading />
      ) : (
        <Notice title={say.notFound.title} text={say.notFound.text}>
          <Action label={say.notFound.action} onPress={() => router.replace("/")} />
        </Notice>
      )}
    </View>
  );
}

type Place = "rooms" | "plan" | "money" | "house" | "association" | "place" | "viewing";

function Whole({ home: h }: { home: Home }) {
  const t = useTheme();
  const { say, format, t: c, a } = useWords();
  const { portal } = useApp();
  const { circle, person } = useMe();
  const now = useNow();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const tops = useRef<Record<string, number>>({});
  const [reached, setReached] = useState(0);
  const [dark, setDark] = useState(true);
  const [open, setOpen] = useState<number>();
  const [bar, setBar] = useState(false);
  const today = now.toISOString().slice(0, 10);
  const rates = portal?.guide?.rates;
  const hero = Math.round(height * 0.62);
  // Counted without a name, for the one who sells the home.
  useEffect(() => gateway.saw(h.id), [h.id]);

  const pictures = useMemo(() => [...h.walk.flatMap((r) => r.pictures), ...h.surroundings, ...(h.plan ? [h.plan] : [])], [h]);
  const show = (p: Picture) => setOpen(pictures.findIndex((x) => x.id === p.id));
  const visit = circle.visits.filter((v) => v.listingId === h.id && v.checkedInAt).sort((x, y) => y.checkedInAt!.localeCompare(x.checkedInAt!))[0];

  const onScroll = ({ nativeEvent: { contentOffset } }: NativeSyntheticEvent<NativeScrollEvent>) => {
    // One step for every half screen, so that the page is not drawn again for every hair's breadth.
    const next = Math.floor(contentOffset.y / (height / 2));
    if (next > reached) setReached(next);
    const over = contentOffset.y < hero - insets.top - 44;
    if (over !== dark) setDark(over);
    const between = contentOffset.y > hero && contentOffset.y + height * 0.75 < (tops.current.viewing ?? Infinity);
    if (between !== bar) setBar(between);
  };
  const near = (id: string) => (tops.current[id] ?? Infinity) < (reached / 2 + 2.5) * height;
  /** A part of the page that can be gone to, and whose pictures wait until someone comes close. */
  const at = (id: string, children: ReactNode) => (
    <View key={id} onLayout={(e) => void (tops.current[id] = e.nativeEvent.layout.y)}>
      {children}
    </View>
  );
  const goTo = (id: string) => {
    const y = tops.current[id];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - insets.top - 60), animated: !reduced });
  };
  // The first rooms have to be measured before anyone knows how near they are.
  const [, measured] = useState(false);
  const { del } = useLocalSearchParams<{ del?: string }>();
  useEffect(() => {
    const timers = [setTimeout(() => measured(true), 80), del ? setTimeout(() => goTo(del), 420) : undefined];
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the part that was asked for
  }, []);

  const s = say.home.sections;
  const parts: [Place, string][] = [
    ["rooms", s.rooms],
    ...(h.plan ? [["plan", say.home.walk.plan] as [Place, string]] : []),
    ["money", s.money],
    ...(hasHouse(h) ? [["house", s.house] as [Place, string]] : []),
    ...(h.association || h.documents.length ? [["association", h.association ? s.association : say.home.documents.title] as [Place, string]] : []),
    ...(hasPlace(h) ? [["place", s.place] as [Place, string]] : []),
    ["viewing", s.viewing],
  ];
  return (
    <View style={{ flex: 1, backgroundColor: t.ground }}>
      <Stack.Screen options={{ title: dark ? "" : h.address, headerTintColor: dark ? "#fff" : t.ink, headerStyle: { backgroundColor: dark ? "transparent" : t.ground }, headerRight: () => <SaveButton home={h} plain={!dark} /> }} />
      {dark && <WhiteClock />}
      <ScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={64} refreshControl={<Pull top={insets.top} />} contentInsetAdjustmentBehavior="never" contentContainerStyle={{ gap: 56 }}>
        <View>
          <Link.AppleZoomTarget>
            <View style={{ height: hero, overflow: "hidden", backgroundColor: "#10201C" }}>
              {/* A slow step into the room, once. Whoever wants less motion gets the picture as it is. */}
              <Animated.View style={[{ flex: 1 }, !reduced && { animationName: { from: { transform: [{ scale: 1 }] }, to: { transform: [{ scale: 1.07 }] } }, animationDuration: "14s", animationTimingFunction: cubicBezier(0.3, 0, 0.4, 1), animationFillMode: "forwards" }]}>
                <Photo picture={h.hero} width={1600} focus={h.heroFocus} style={{ aspectRatio: undefined, height: "100%" }} />
              </Animated.View>
              <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + 72, experimental_backgroundImage: "linear-gradient(#10201C99, #10201C00)" }} />
              <Altered picture={h.hero} style={{ position: "absolute", left: 0, bottom: 0, right: 0 }} />
            </View>
          </Link.AppleZoomTarget>
          <Part gap={8} style={{ paddingTop: 24 }}>
            <Body strong>{say.status[h.status]}</Body>
            <Display size={52} level={1}>
              {h.address}
            </Display>
            <Body soft>{[...new Set([h.area, h.city, h.municipality])].filter(Boolean).join(", ")}</Body>
            {visit && (
              <View style={{ paddingTop: 12 }}>
                <Action label={c.room.pass} onPress={() => router.push({ pathname: "/visningspass/[id]", params: { id: visit.id } })} />
              </View>
            )}
          </Part>
        </View>
        <Reach />
        {h.early !== undefined && (
          <Part gap={4}>
            <Body strong>{h.early ? say.home.early.title(format.date(new Date(h.early))) : say.home.early.own}</Body>
            {h.early ? <Body>{say.home.early.note}</Body> : null}
          </Part>
        )}
        <Part gap={0}>
          <Row label={say.facts.price}>{h.price && <Body strong>{format.money(h.price)}</Body>}</Row>
          <Row label={say.facts.fee}>{h.monthlyFee && format.perMonth(h.monthlyFee)}</Row>
          <Row label={say.facts.area}>{h.livingArea && <Area value={h.livingArea} />}</Row>
          <Row label={say.facts.rooms}>{h.roomCount && format.decimal(h.roomCount)}</Row>
          <Row label={say.facts.floor}>{h.floor && say.facts.floorOf(h.floor, h.floors)}</Row>
          <Row label={say.facts.built}>{h.builtYear && String(h.builtYear)}</Row>
          <Row label={say.facts.energy}>{h.energyClass}</Row>
        </Part>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel={say.nav.onPage} contentContainerStyle={{ paddingHorizontal: gutter, gap: 8 }} style={{ flexGrow: 0 }}>
          {parts.map(([id, label]) => (
            <Press key={id} onPress={() => goTo(id)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderWidth: 1, borderColor: t.inkSoft }}>
              <Body>{label}</Body>
            </Press>
          ))}
        </ScrollView>
        {(h.headline || h.description.length > 0) && (
          <Part>
            {say.home.translated.note ? (
              <Body small soft>
                {say.home.translated.note}
              </Body>
            ) : null}
            {h.headline && <Display size={36}>{h.headline}</Display>}
            {h.description.length > 0 && (
              <Long lead about={h.address}>
                {h.description}
              </Long>
            )}
            {h.highlights.length > 0 && (
              <View style={{ gap: 6, paddingLeft: 16, borderLeftWidth: 1, borderColor: t.accent }}>
                {h.highlights.map((x) => (
                  <Body key={x}>{x}</Body>
                ))}
              </View>
            )}
          </Part>
        )}
        {at("rooms", <Part title={say.home.walk.title} />)}
        {h.walk.map((r, i) => at(`room-${r.id}`, <RoomPictures room={r} near={i < 2 || near(`room-${r.id}`)} onOpen={show} />))}
        {h.locked ? <Ajar home={h} /> : null}
        {at("plan", h.plan ? <Plan plan={h.plan} rooms={h.walk} onPick={(id) => goTo(`room-${id}`)} onOpen={() => show(h.plan!)} /> : h.locked ? null : <Part><Body soft>{say.home.walk.noPlan}</Body></Part>)}
        {at("money", <Money home={h} today={today} rates={rates} />)}
        {hasHouse(h) && at("house", <House home={h} />)}
        {(h.association || h.documents.length > 0) && at("association", <Association home={h} today={today} rates={rates} />)}
        {hasPlace(h) && at("place", <Place home={h} now={now} near={near("place")} onOpen={show} />)}
        {person && !h.locked && (
          <Part title={a.home.ask}>
            <Second icon="ask" label={say.nav.ask} accessibilityRole="link" onPress={() => router.push({ pathname: "/fraga", params: { om: h.id } })} />
          </Part>
        )}
        {at(
          "viewing",
          <Night>
            <Viewing home={h} agent={portal?.agent} now={now} />
          </Night>,
        )}
      </ScrollView>
      <ContactBar home={h} agent={portal?.agent} now={now} shown={bar} onViewing={() => goTo("viewing")} />
      <Gallery pictures={pictures} open={open} onClose={() => setOpen(undefined)} />
    </View>
  );
}

/** Where the short version ends. The door is not shut: it says what is inside and how to get there. */
function Ajar({ home: h }: { home: Home }) {
  const { say } = useWords();
  const w = say.home.locked;
  const { pictures, plan, documents } = h.locked!;
  const kinds = [...new Set(documents)].map((k) => w.kinds[k]!);
  const inside = [pictures > 0 && w.pictures(pictures), plan && w.plan, kinds.length > 0 && w.documents(kinds.join(", ")), w.pass].filter((x): x is string => !!x);
  return (
    <Night>
      <Dark>
        <Display size={40}>{w.title}</Display>
        <Body lead>{w.text}</Body>
        <View style={{ gap: 6 }}>
          {inside.map((x) => (
            <Body key={x}>{x}</Body>
          ))}
        </View>
        <Action label={w.ask} onPress={() => router.push("/begar-tilltrade")} />
        <Quiet icon="key" label={w.have} onPress={() => router.push("/logga-in")} />
        {!h.own && <Quiet label={w.whole} accessibilityRole="link" onPress={() => void Linking.openURL(h.sourceUrl)} />}
      </Dark>
    </Night>
  );
}
