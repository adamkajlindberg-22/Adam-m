import { useState } from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import type { Home, Picture, Room } from "@ljuset/domain";
import { Labelled, Photo } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { gutter, measure } from "@/theme";
import { Body, Display, Part, Quiet } from "@/ui";

const FIRST = 3;
export const WIDEST = 900;

/** One room and its pictures, in the order one walks. They are fetched when the client comes close. */
export function RoomPictures({ room, near, onOpen }: { room: Room; near: boolean; onOpen: (p: Picture) => void }) {
  const t = useTheme();
  const { say } = useWords();
  const [all, setAll] = useState(false);
  const rest = room.pictures.length - FIRST;
  const shown = all || rest <= 1 ? room.pictures : room.pictures.slice(0, FIRST);
  return (
    <View style={{ gap: 12, width: "100%", maxWidth: WIDEST, alignSelf: "center" }}>
      <Display size={30} level={3} style={{ paddingHorizontal: gutter }}>
        {room.label}
      </Display>
      {shown.map((p) => (near ? <Labelled key={p.id} picture={p} width={960} onOpen={() => onOpen(p)} /> : <View key={p.id} style={{ width: "100%", aspectRatio: p.width / p.height, backgroundColor: t.raised }} />))}
      {shown.length < room.pictures.length && (
        <View style={{ paddingHorizontal: gutter }}>
          <Quiet label={say.home.walk.more(rest)} more={room.label} onPress={() => setAll(true)} />
        </View>
      )}
    </View>
  );
}

/** The floor plan. A press on a room leads to its pictures. */
export function Plan({ plan, rooms, onPick, onOpen }: { plan: Picture; rooms: Home["walk"]; onPick: (room: string) => void; onOpen: () => void }) {
  const t = useTheme();
  const { say, a } = useWords();
  const wide = Math.min(useWindowDimensions().width - gutter * 2, measure);
  // A narrow phone makes the smallest rooms smaller than a fingertip, so every area reaches a little outside its walls.
  const least = 44;
  return (
    <Part title={say.home.walk.plan}>
      <Body soft>{a.home.plan}</Body>
      <View style={{ backgroundColor: "#fff", width: wide }}>
        <Photo picture={plan} width={960} contain />
        {rooms.flatMap((r) =>
          (r.plan ?? []).map(([x, y, w, h], n) => {
            const slop = { horizontal: Math.max(0, (least - (w / 100) * wide) / 2), vertical: Math.max(0, (least - (h / 100) * wide * (plan.height / plan.width)) / 2) };
            return (
              <Pressable
                key={`${r.id}-${n}`}
                accessible={!n}
                accessibilityRole="button"
                accessibilityLabel={say.home.walk.goTo(r.label)}
                onPress={() => onPick(r.id)}
                hitSlop={{ left: slop.horizontal, right: slop.horizontal, top: slop.vertical, bottom: slop.vertical }}
                style={({ pressed }) => ({ position: "absolute", left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, backgroundColor: pressed ? "#9E443033" : "#9E44300A", borderWidth: 1, borderColor: pressed ? t.action : "#9E443066" })}
              />
            );
          }),
        )}
      </View>
      <Quiet label={say.home.walk.open(say.home.walk.plan)} onPress={onOpen} />
    </Part>
  );
}
