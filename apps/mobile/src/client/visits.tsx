import { router } from "expo-router";
import { Pressable, View } from "react-native";
import type { Circle, Home, Visit } from "@ljuset/domain";
import { Photo } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Body, Display, Quiet } from "@/ui";

/** Every visit that still means something: what is ahead, and what has been. */
export function visitsOf(circle: Circle, homes: Home[], now: Date): { visit: Visit; home: Home }[] {
  const at = now.toISOString();
  return circle.visits
    .flatMap((visit) => {
      const home = homes.find((h) => h.id === visit.listingId);
      // A viewing goes on for a while after it has begun, and that is just when the pass is needed.
      return home && !visit.cancelledAt && (visit.checkedInAt || !visit.start || Date.parse(visit.start) + 24 * 60 * 60_000 > Date.parse(at)) ? [{ visit, home }] : [];
    })
    .sort((x, y) => (y.visit.start ?? y.visit.createdAt).localeCompare(x.visit.start ?? x.visit.createdAt));
}
export const openPass = (id: string) => router.push({ pathname: "/visningspass/[id]", params: { id } });

export function VisitLine({ visit: v, home }: { visit: Visit; home: Home }) {
  const theme = useTheme();
  const { t, a, format } = useWords();
  const { circle } = useMe();
  const diary = circle.diaries.find((d) => d.id === v.id);
  const said = circle.feedback.find((f) => f.id === v.id);
  const when = v.checkedInAt ? t.room.visited(format.date(new Date(v.checkedInAt))) : [t.room.upcoming, v.start && `${format.day(new Date(v.start))} ${format.time(new Date(v.start))}`].filter(Boolean).join(", ");
  return (
    <View style={{ paddingVertical: 16, borderBottomWidth: 1, borderColor: theme.line }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`${home.address}. ${when}. ${v.checkedInAt ? t.room.pass : a.viewing.notes}`} onPress={() => openPass(v.id)} style={{ flexDirection: "row", gap: 16 }}>
        <Photo picture={home.hero} width={320} focus={home.heroFocus} decorative style={{ width: 88, aspectRatio: 1 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Display size={26} level={3}>
            {home.address}
          </Display>
          <Body soft>{when}</Body>
          {diary?.notes ? <Body lines={2}>{diary.notes}</Body> : null}
          {said ? <Body soft>{t.pass.interest[said.interest]}</Body> : null}
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24, paddingLeft: 104 }}>
        <Quiet label={v.checkedInAt ? t.room.pass : a.viewing.notes} more={home.address} onPress={() => openPass(v.id)} />
        {!v.checkedInAt && <Quiet label={t.room.cancel} more={home.address} onPress={() => pocket.do({ do: "cancel", visitId: v.id })} />}
      </View>
    </View>
  );
}
