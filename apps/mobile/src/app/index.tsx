import { Link } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, useWindowDimensions, View } from "react-native";
import { summarize, type HomeSummary } from "@ljuset/domain";
import { format, sv } from "@ljuset/i18n";
import { usePortal } from "@/portal";
import { gutter, useTheme } from "@/theme";
import { Action, Area, Body, Display, Notice, Photo } from "@/ui";

export default function Homes() {
  const t = useTheme();
  const { state, reload } = usePortal();
  const [pulling, setPulling] = useState(false);
  const columns = useWindowDimensions().width >= 700 ? 2 : 1;

  if (state.status === "loading") return <ActivityIndicator style={{ flex: 1 }} color={t.ink} accessibilityLabel={sv.loading} />;
  if (state.status === "failed") {
    return (
      <Notice title={sv.app.offline.title} text={sv.app.offline.text}>
        <Action label={sv.error.action} onPress={() => void reload()} />
      </Notice>
    );
  }
  const homes = state.portal.homes.map(summarize);
  if (!homes.length) return <Notice title={sv.homes.empty.title} text={sv.homes.empty.text} />;

  return (
    <FlatList
      key={columns}
      data={homes}
      numColumns={columns}
      keyExtractor={(h) => h.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ gap: 48, paddingBottom: 64 }}
      columnWrapperStyle={columns > 1 ? { gap: gutter, paddingHorizontal: gutter } : undefined}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: gutter, paddingTop: 8 }}>
          <Display size={56}>{sv.homes.title}</Display>
          {state.stale && <Body soft>{sv.app.stale}</Body>}
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor={t.ink}
          onRefresh={() => {
            setPulling(true);
            void reload().finally(() => setPulling(false));
          }}
        />
      }
      renderItem={({ item }) => <Card home={item} />}
    />
  );
}

function Card({ home: h }: { home: HomeSummary }) {
  const t = useTheme();
  return (
    <Link href={{ pathname: "/bostader/[slug]", params: { slug: h.slug } }} asChild>
      <Pressable style={{ flex: 1, gap: 12 }} accessibilityRole="link" accessibilityLabel={`${h.address}, ${sv.status[h.status]}`}>
        {/* On iOS the picture grows into the next screen, as on the web. */}
        <Link.AppleZoom>
          <Photo picture={h.hero} width={960} decorative style={{ aspectRatio: 3 / 2 }} />
        </Link.AppleZoom>
        <View style={{ paddingHorizontal: gutter, gap: 4 }}>
          <Body strong>{sv.status[h.status]}</Body>
          <Display size={40}>{h.address}</Display>
          <Body soft>{[...new Set([h.area, h.municipality])].filter(Boolean).join(", ")}</Body>
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderColor: t.line }}>
            {h.price && <Body strong>{format.money(h.price)}</Body>}
            {h.roomCount && <Body>{sv.facts.roomCount(format.decimal(h.roomCount))}</Body>}
            {h.livingArea && <Area value={h.livingArea} />}
            {h.monthlyFee && <Body>{format.perMonth(h.monthlyFee)}</Body>}
          </View>
        </View>
      </Pressable>
    </Link>
  );
}
