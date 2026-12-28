import { useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import type { Home, Picture, Room } from "@ljuset/domain";
import { Labelled, Photo } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { gutter, measure } from "@/theme";
import { Body, Display, Part, Quiet } from "@/ui";

export const WIDEST = 900;
const GAP = 8;

/** One room and its pictures, in the order one walks. They lie side by side, so that a room with ten pictures is no longer than one with two. */
export function RoomPictures({ room, near, onOpen }: { room: Room; near: boolean; onOpen: (p: Picture) => void }) {
  const t = useTheme();
  const { say } = useWords();
  const { width, height } = useWindowDimensions();
  const [reached, setReached] = useState(1);
  const many = room.pictures.length > 1;
  // The next picture looks in from the side, which says that there is one.
  const widest = Math.min(width, WIDEST) * (many ? 0.86 : 1);
  // The lowest picture sets the height, so that no wide one is cut to the shape of a tall one. A panorama gives a little.
  const tall = Math.min(widest * Math.max(0.6, Math.min(...room.pictures.map((p) => p.height / p.width))), height * 0.6);
  const wide = room.pictures.map((p) => Math.min(widest, tall * (p.width / p.height)));
  const starts = wide.map((_, i) => wide.slice(0, i).reduce((x, w) => x + w + GAP, 0));
  const title = (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 16, paddingHorizontal: gutter }}>
      <Display size={30} level={3} style={{ flexShrink: 1 }}>
        {room.label}
      </Display>
      {many && (
        <Body small soft>
          {say.home.walk.count(room.pictures.length)}
        </Body>
      )}
    </View>
  );
  const picture = (p: Picture, i: number) => {
    const size = { width: many ? wide[i]! : ("100%" as const), aspectRatio: undefined, height: many ? tall : widest * (p.height / p.width) };
    return near && i <= reached + 1 ? <Labelled key={p.id} picture={p} width={960} style={size} onOpen={() => onOpen(p)} /> : <View key={p.id} style={{ ...size, backgroundColor: t.raised }} />;
  };
  return (
    <View style={{ gap: 12, width: "100%", maxWidth: many ? undefined : WIDEST, alignSelf: "center" }}>
      {title}
      {many ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          snapToOffsets={starts}
          scrollEventThrottle={64}
          onScroll={({ nativeEvent: { contentOffset } }) => {
            const at = starts.findLastIndex((x) => x <= contentOffset.x + widest / 2);
            if (at > reached) setReached(at);
          }}
          contentContainerStyle={{ gap: GAP, paddingHorizontal: gutter }}
        >
          {room.pictures.map(picture)}
        </ScrollView>
      ) : (
        room.pictures.map(picture)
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
