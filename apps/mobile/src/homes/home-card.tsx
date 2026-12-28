import { Link } from "expo-router";
import { Pressable, View } from "react-native";
import type { Home } from "@ljuset/domain";
import { Altered, Photo } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { gutter } from "@/theme";
import { Area, Body, Display } from "@/ui";
import { SaveButton } from "./save-button";

export const placeOf = (h: Pick<Home, "area" | "municipality">) => [...new Set([h.area, h.municipality])].filter(Boolean).join(", ");

export function HomeCard({ home: h, columns = 1 }: { home: Home; first?: boolean; columns?: number }) {
  const t = useTheme();
  const { say, format } = useWords();
  const status = h.early ? say.home.early.title(format.date(new Date(h.early))) : say.status[h.status];
  const side = columns > 1 ? 0 : gutter;
  return (
    <View style={{ flex: 1 }}>
      <Link href={{ pathname: "/bostader/[slug]", params: { slug: h.slug } }} asChild>
        <Pressable style={{ gap: 12 }} accessibilityRole="link" accessibilityLabel={[h.address, status, h.price && format.money(h.price)].filter(Boolean).join(", ")}>
          {/* On an iPhone the picture grows into the next screen, as on the web. */}
          <Link.AppleZoom>
            <Photo picture={h.hero} width={960} focus={h.heroFocus} decorative style={{ aspectRatio: 3 / 2 }} />
          </Link.AppleZoom>
          <View style={{ paddingHorizontal: side, gap: 4 }}>
            <Body strong>{status}</Body>
            <Display size={40}>{h.address}</Display>
            <Body soft>{placeOf(h)}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20, marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderColor: t.line }}>
              {!!h.price && <Body strong>{format.money(h.price)}</Body>}
              {!!h.roomCount && <Body>{say.facts.roomCount(format.decimal(h.roomCount))}</Body>}
              {!!h.livingArea && <Area value={h.livingArea} />}
              {!!h.monthlyFee && <Body>{format.perMonth(h.monthlyFee)}</Body>}
            </View>
          </View>
        </Pressable>
      </Link>
      <View style={{ position: "absolute", top: 0, right: 0 }}>
        <SaveButton home={h} />
      </View>
      {h.hero.altered && (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 56 }}>
          <Altered picture={h.hero} />
        </View>
      )}
    </View>
  );
}
