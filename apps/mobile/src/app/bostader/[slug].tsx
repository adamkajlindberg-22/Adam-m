import * as Haptics from "expo-haptics";
import { Link, useLocalSearchParams } from "expo-router";
import type { ReactNode } from "react";
import { Linking, ScrollView, useWindowDimensions, View } from "react-native";
import { upcomingViewings } from "@ljuset/domain";
import { usePortal } from "@/portal";
import { useTheme, useWords } from "@/settings";
import { gutter } from "@/theme";
import { Action, Area, Body, Display, Notice, Photo } from "@/ui";

export default function Home() {
  const t = useTheme();
  const { say, format } = useWords();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { state } = usePortal();
  const { height } = useWindowDimensions();
  const portal = state.status === "ready" ? state.portal : undefined;
  const h = portal?.homes.find((x) => x.slug === slug);
  if (!h) return <Notice title={say.notFound.title} text={say.notFound.text} />;

  const viewing = upcomingViewings(h, new Date())[0];
  const phone = portal?.agent?.phone;
  const row = (label: string, value: ReactNode) =>
    value ? (
      <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", gap: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: t.line }}>
        <Body soft>{label}</Body>
        {typeof value === "object" ? value : <Body>{value}</Body>}
      </View>
    ) : null;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 80, gap: 40 }}>
      <Link.AppleZoomTarget>
        <View>
          <Photo picture={h.hero} width={1600} style={{ aspectRatio: undefined, height: height * 0.62 }} />
        </View>
      </Link.AppleZoomTarget>
      <View style={{ paddingHorizontal: gutter, gap: 8, marginTop: -16 }}>
        <Body strong>{say.status[h.status]}</Body>
        <Display size={56}>{h.address}</Display>
        <Body soft>{[...new Set([h.area, h.city])].filter(Boolean).join(", ")}</Body>
      </View>
      <View style={{ paddingHorizontal: gutter }}>
        {row(say.facts.price, h.price && format.money(h.price))}
        {row(say.facts.fee, h.monthlyFee && format.perMonth(h.monthlyFee))}
        {row(say.facts.area, h.livingArea && <Area value={h.livingArea} />)}
        {row(say.facts.rooms, h.roomCount && format.decimal(h.roomCount))}
        {row(say.facts.floor, h.floor && say.facts.floorOf(h.floor, h.floors))}
        {row(say.facts.built, h.builtYear && String(h.builtYear))}
        {row(say.facts.energy, h.energyClass)}
      </View>
      <View style={{ paddingHorizontal: gutter, gap: 16 }}>
        {say.home.translated.note && <Body soft>{say.home.translated.note}</Body>}
        {h.headline && <Display size={32}>{h.headline}</Display>}
        {h.description.map((p, i) => (
          <Body key={i}>{p}</Body>
        ))}
      </View>
      {h.walk.map((r) => (
        <View key={r.id} style={{ gap: 12 }}>
          <Display size={28} style={{ paddingHorizontal: gutter }}>
            {r.label}
          </Display>
          {r.pictures.map((p) => (
            <Photo key={p.id} picture={p} width={960} />
          ))}
        </View>
      ))}
      <View style={{ paddingHorizontal: gutter, gap: 16 }}>
        <Display size={40}>{say.home.viewing.title}</Display>
        <Body>{viewing ? say.home.viewing.time(format.day(new Date(viewing.start)), format.time(new Date(viewing.start)), viewing.end && format.time(new Date(viewing.end))) : say.home.viewing.none}</Body>
        {phone && (
          <Action
            label={`${say.home.viewing.call} ${phone}`}
            onPress={() => {
              void Haptics.selectionAsync();
              void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`);
            }}
          />
        )}
      </View>
    </ScrollView>
  );
}
