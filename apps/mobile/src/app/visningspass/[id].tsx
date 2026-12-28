import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Notes } from "@/client/notes";
import { Screen } from "@/screen";
import { Night, useWords } from "@/settings";
import { useApp, useMe } from "@/state";
import { Action, Body, Display, Notice, Part, Quiet } from "@/ui";

export default function PassPage() {
  return (
    <Night>
      <Pass />
    </Night>
  );
}
/** Made to be used with one hand in somebody else's kitchen, with or without signal. */
function Pass() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, a, say, format } = useWords();
  const { circle } = useMe();
  const { portal } = useApp();
  const visit = circle.visits.find((v) => v.id === id && !v.cancelledAt);
  if (!visit)
    return (
      <Screen>
        <Notice title={say.notFound.title} text={t.signIn.needed}>
          <Action label={a.tabs.viewing} onPress={() => router.replace("/visning")} />
        </Notice>
      </Screen>
    );
  const home = portal?.homes.find((h) => h.id === visit.listingId);
  const day = (iso: string) => `${format.date(new Date(iso))} ${format.time(new Date(iso))}`;
  return (
    <Screen gap={32}>
      <Part gap={8}>
        <Display size={44} level={1}>
          {home?.address ?? t.pass.title}
        </Display>
        <Body soft>{visit.checkedInAt ? t.pass.checkedIn(day(visit.checkedInAt)) : [t.pass.coming, visit.start && day(visit.start)].filter(Boolean).join(", ")}</Body>
        <Body soft>{t.pass.text}</Body>
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
          {home && <Quiet icon="home" label={a.pass.open} onPress={() => router.navigate({ pathname: "/bostader/[slug]", params: { slug: home.slug } })} />}
          {!visit.checkedInAt && <Quiet icon="scan" label={a.viewing.scan} onPress={() => router.push("/skanna")} />}
        </View>
      </Part>
      <Part>
        <Notes key={visit.id} visit={visit} />
      </Part>
    </Screen>
  );
}
