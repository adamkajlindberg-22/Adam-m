import { router } from "expo-router";
import { View } from "react-native";
import { AskNotices } from "@/client/ask-notices";
import { openPass, visitsOf, VisitLine } from "@/client/visits";
import { routeTo } from "@/homes/house";
import { CalendarButton } from "@/homes/viewing";
import { Photo } from "@/pictures";
import { nextViewing } from "@/pocket";
import { Screen } from "@/screen";
import { useWords } from "@/settings";
import { pocket, useApp, useMe, useNow } from "@/state";
import { Action, Body, Display, Part, Quiet, Second } from "@/ui";

/** Where a client looks on the way to a viewing, and in the hall. */
export default function Viewing() {
  const { t, a, format } = useWords();
  const { portal } = useApp();
  const { circle, person } = useMe();
  const now = useNow();
  const next = nextViewing(circle, portal, now);
  const visits = visitsOf(circle, portal?.homes ?? [], now).filter((v) => v.visit.id !== next?.visitId);
  const day = next && format.day(new Date(next.start));
  const scan = () => router.push("/skanna");
  return (
    <Screen tab refresh>
      <Part gap={16}>
        <Display size={56} level={1}>
          {a.viewing.title}
        </Display>
        {!next && (
          <>
            <Body lead>{person ? a.viewing.none.text : a.viewing.closed}</Body>
            <Action icon="scan" label={a.viewing.scan} onPress={scan} />
          </>
        )}
      </Part>
      {next && (
        <View style={{ gap: 20 }}>
          <Photo picture={next.home.hero} width={1200} focus={next.home.heroFocus} decorative style={{ aspectRatio: 3 / 2 }} />
          <Part gap={8}>
            <Body strong>{a.viewing.next}</Body>
            <Display size={44}>{next.home.address}</Display>
            <Body lead>{`${day!.charAt(0).toUpperCase()}${day!.slice(1)}, ${format.time(new Date(next.start))}${next.end ? `–${format.time(new Date(next.end))}` : ""}`}</Body>
            <Body soft>{a.viewing.there}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingTop: 12 }}>
              <Action icon="scan" label={a.viewing.scan} onPress={scan} />
              <Second label={a.viewing.notes} onPress={() => openPass(next.visitId)} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
              <CalendarButton home={next.home} start={next.start} end={next.end} />
              {next.home.position && <Quiet icon="route" label={a.home.route} accessibilityRole="link" onPress={() => routeTo(next.home.position!)} />}
              <Quiet icon="home" label={a.pass.open} accessibilityRole="link" onPress={() => router.push({ pathname: "/bostader/[slug]", params: { slug: next.home.slug } })} />
              <Quiet label={t.room.cancel} more={next.home.address} onPress={() => pocket.do({ do: "cancel", visitId: next.visitId })} />
            </View>
          </Part>
        </View>
      )}
      {person && (
        <Part>
          <AskNotices />
        </Part>
      )}
      {visits.length > 0 && (
        <Part title={a.viewing.passes} gap={4}>
          {visits.map((v) => (
            <VisitLine key={v.visit.id} {...v} />
          ))}
        </Part>
      )}
      {!person && (
        <Part gap={4}>
          <Body strong>{t.key.viewing.known}</Body>
          <Quiet label={a.account.signIn} onPress={() => router.push("/logga-in")} />
        </Part>
      )}
    </Screen>
  );
}
