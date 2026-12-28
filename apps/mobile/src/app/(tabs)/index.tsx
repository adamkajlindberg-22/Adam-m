import { useState } from "react";
import { FlatList, useWindowDimensions, View } from "react-native";
import { GoodToHave } from "@/homes/good-to-have";
import { HomeCard } from "@/homes/home-card";
import { Pull, Reach, useTop } from "@/screen";
import { useTheme, useWords } from "@/settings";
import { pocket, useApp } from "@/state";
import { gutter } from "@/theme";
import { Action, Choice, Display, Loading, Notice } from "@/ui";

export default function Homes() {
  const t = useTheme();
  const { say, a } = useWords();
  const { portal, saved, online } = useApp();
  const [show, setShow] = useState<"all" | "saved">("all");
  const top = useTop(true);
  const columns = useWindowDimensions().width >= 700 ? 2 : 1;

  if (!portal) {
    if (online === undefined) return <Loading />;
    return (
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: t.ground }}>
        <Notice title={say.app.offline.title} text={say.app.offline.text}>
          <Action label={say.error.action} onPress={() => void pocket.refresh()} />
        </Notice>
      </View>
    );
  }
  const homes = show === "all" ? portal.homes : saved.flatMap((id) => portal.homes.find((h) => h.id === id) ?? []);
  return (
    <FlatList
      key={columns}
      style={{ backgroundColor: t.ground }}
      data={homes}
      numColumns={columns}
      keyExtractor={(h) => h.id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ gap: 48, paddingTop: top + 12, paddingBottom: 64 }}
      columnWrapperStyle={columns > 1 ? { gap: gutter, paddingHorizontal: gutter } : undefined}
      ListHeaderComponent={
        <View style={{ gap: 20 }}>
          <Reach />
          <View style={{ paddingHorizontal: gutter, gap: 20 }}>
            <Display size={56} level={1}>
              {say.homes.title}
            </Display>
            <Choice
              hidden
              label={say.homes.filter}
              value={show}
              onChange={setShow}
              options={[
                { value: "all", label: a.homes.all },
                { value: "saved", label: `${a.homes.saved}${saved.length ? ` (${saved.length})` : ""}` },
              ]}
            />
          </View>
        </View>
      }
      ListEmptyComponent={show === "saved" ? <Notice title={a.homes.none.title} text={a.homes.none.text} /> : <Notice title={say.homes.empty.title} text={say.homes.empty.text} />}
      ListFooterComponent={<GoodToHave />}
      refreshControl={<Pull top={top} />}
      renderItem={({ item, index }) => <HomeCard home={item} first={index === 0} columns={columns} />}
    />
  );
}
