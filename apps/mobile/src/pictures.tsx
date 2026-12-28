import { Image } from "expo-image";
import { useState, type ReactNode } from "react";
import { FlatList, Modal, Text, useWindowDimensions, View, type StyleProp, type ImageStyle, type ViewStyle } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import type { Picture } from "@ljuset/domain";
import { gateway } from "./gateway";
import type { Attached } from "./offline/queue";
import { at, keptPicture } from "./phone/files";
import { keptKey, widthFor } from "./pocket";
import { Night, useTheme, useWords } from "./settings";
import { pocket } from "./state";
import { gutter, type } from "./theme";
import { Body, IconButton, Press } from "./ui";

/** The phone's own copy when there is one, so that a home looks the same in a stairwell without signal. */
export function pictureSource(p: Picture, width: number) {
  const kept = keptPicture(keptKey(p.path));
  if (kept && width <= 1000) return { uri: kept };
  const w = widthFor(p.widths, width);
  return { uri: gateway.picture(p.path, w), cacheKey: `${p.path}-${w}` };
}

export function Photo({ picture, width, style, focus, decorative, contain }: { picture: Picture; width: number; style?: StyleProp<ImageStyle>; focus?: [number, number]; decorative?: boolean; contain?: boolean }) {
  // Out of signal the large one cannot be fetched, and the kept one is far better than nothing.
  const [failed, setFailed] = useState(false);
  const kept = failed && keptPicture(keptKey(picture.path));
  return (
    <Image
      source={kept ? { uri: kept } : pictureSource(picture, width)}
      placeholder={picture.blur ? { uri: picture.blur } : undefined}
      placeholderContentFit={contain ? "contain" : "cover"}
      contentFit={contain ? "contain" : "cover"}
      contentPosition={focus ? { left: `${focus[0]}%`, top: `${focus[1]}%` } : undefined}
      transition={240}
      accessible={!decorative}
      accessibilityLabel={decorative ? undefined : picture.alt}
      alt={decorative ? "" : picture.alt}
      onError={() => setFailed(true)}
      style={[{ aspectRatio: picture.width / picture.height, width: "100%" }, style]}
    />
  );
}

/** The client's own picture: from the phone while it lies there, and otherwise from the portal, which asks who wants to see it. */
export function ownSource(file: string, fresh?: Attached[]) {
  const own = fresh?.find((f) => f.name === file) ?? pocket.ownFile(file);
  return own ? { uri: at(typeof own === "string" ? own : own.uri) } : gateway.file(file);
}

/** What has been changed in a picture, and one press to what it was. The label goes wherever the picture goes. */
export function Altered({ picture, original, onToggle, style }: { picture: Picture; original?: boolean; onToggle?: () => void; style?: StyleProp<ViewStyle> }) {
  const { say } = useWords();
  if (!picture.altered) return null;
  const { ai, what, original: before } = picture.altered;
  const box = { backgroundColor: "#10201CE6", paddingHorizontal: 12, paddingVertical: 8, alignSelf: "flex-start", maxWidth: "100%" } as const;
  const text = { fontFamily: type.text, fontSize: 14, lineHeight: 20, color: "#E6ECEE" } as const;
  return (
    <View style={[{ alignItems: "flex-start" }, style]}>
      <View style={box}>
        <Text style={text}>{original ? say.home.walk.before : `${ai ? say.home.walk.alteredByAi : say.home.walk.altered}: ${what}`}</Text>
      </View>
      {before && onToggle && (
        <Press onPress={onToggle} accessibilityState={{ selected: !!original }} style={[box, { minHeight: 44, justifyContent: "center", backgroundColor: "#E6ECEE" }]}>
          <Text style={[text, { fontFamily: type.strong, color: "#10201C" }]}>{original ? say.home.walk.after : say.home.walk.original}</Text>
        </Press>
      )}
    </View>
  );
}

/** A picture with its label. The original takes its place for as long as the client wants to see it. */
export function Labelled({ picture, width, style, onOpen, focus, children }: { picture: Picture; width: number; style?: StyleProp<ImageStyle>; onOpen?: () => void; focus?: [number, number]; children?: ReactNode }) {
  const { say } = useWords();
  const [original, setOriginal] = useState(false);
  const shown = (original && picture.altered?.original) || picture;
  const photo = <Photo picture={shown} width={width} style={style} focus={focus} decorative={!!onOpen} />;
  return (
    <View>
      {onOpen ? (
        <Press wide accessibilityRole="imagebutton" accessibilityLabel={say.home.walk.open(picture.alt)} onPress={onOpen}>
          {photo}
        </Press>
      ) : (
        photo
      )}
      <Altered picture={picture} original={original} onToggle={() => setOriginal(!original)} style={{ position: "absolute", left: 0, bottom: 0, right: 0 }} />
      {children}
    </View>
  );
}

/* ---- One picture at a time, as large as the phone ---- */

export function Gallery({ pictures, open, onClose }: { pictures: Picture[]; open: number | undefined; onClose: () => void }) {
  return (
    <Modal visible={open !== undefined} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose} supportedOrientations={["portrait", "landscape"]}>
      {open !== undefined && (
        <GestureHandlerRootView style={{ flex: 1 }}>
          <Night>
            <Pages pictures={pictures} from={open} onClose={onClose} />
          </Night>
        </GestureHandlerRootView>
      )}
    </Modal>
  );
}
function Pages({ pictures, from, onClose }: { pictures: Picture[]; from: number; onClose: () => void }) {
  const t = useTheme();
  const { say } = useWords();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [here, setHere] = useState(from);
  const [large, setLarge] = useState(false);
  const [original, setOriginal] = useState(false);
  const p = pictures[here]!;
  return (
    <View style={{ flex: 1, backgroundColor: "#0A1614" }}>
      <FlatList
        data={pictures}
        horizontal
        pagingEnabled
        scrollEnabled={!large}
        initialScrollIndex={from}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        keyExtractor={(x) => x.id}
        windowSize={3}
        initialNumToRender={1}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const next = Math.round(e.nativeEvent.contentOffset.x / width);
          if (next !== here) setOriginal(false);
          setHere(next);
        }}
        renderItem={({ item, index }) => (
          <Zoom width={width} height={height} onLarge={setLarge}>
            <Photo picture={(index === here && original && item.altered?.original) || item} width={1600} contain style={{ width, height, aspectRatio: undefined }} />
          </Zoom>
        )}
      />
      <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top, left: 0, right: 0, flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingLeft: gutter }}>
        <Body small soft live>
          {say.gallery.count(here + 1, pictures.length)}
        </Body>
        <IconButton name="close" label={say.gallery.close} onPress={onClose} />
      </View>
      <View pointerEvents="box-none" style={{ position: "absolute", bottom: 0, left: 0, right: 0, paddingBottom: insets.bottom + 12, backgroundColor: large ? "transparent" : `${t.ground}CC` }}>
        <Altered picture={p} original={original} onToggle={() => setOriginal(!original)} />
        {!large && <Body style={{ paddingHorizontal: gutter, paddingTop: 12 }}>{p.caption ?? p.alt}</Body>}
      </View>
    </View>
  );
}

const MOST = 4;
/** Two fingers to come closer, one to look around, and two quick presses to do either at once. */
function Zoom({ width, height, onLarge, children }: { width: number; height: number; onLarge: (large: boolean) => void; children: ReactNode }) {
  const reduced = useReducedMotion();
  const [large, setLarge] = useState(false);
  const scale = useSharedValue(1);
  const from = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const start = useSharedValue({ x: 0, y: 0 });
  const tell = (on: boolean) => {
    setLarge(on);
    onLarge(on);
  };
  const soft = { duration: 300, dampingRatio: 1 };
  const settle = (to: number) => {
    "worklet";
    const s = Math.min(MOST, Math.max(1, to));
    const [mx, my] = [((s - 1) * width) / 2, ((s - 1) * height) / 2];
    const put = (v: number) => (reduced ? withTiming(v, { duration: 0 }) : withSpring(v, soft));
    scale.set(put(s));
    x.set(put(Math.max(-mx, Math.min(mx, x.get()))));
    y.set(put(Math.max(-my, Math.min(my, y.get()))));
    return s > 1.02;
  };
  const pinch = Gesture.Pinch()
    .onStart(() => from.set(scale.get()))
    .onUpdate((e) => scale.set(Math.max(0.8, Math.min(MOST * 1.2, from.get() * e.scale))))
    .onEnd(() => {
      const on = settle(scale.get());
      scheduleOnRN(tell, on);
    });
  const pan = Gesture.Pan()
    .enabled(large)
    .onStart(() => start.set({ x: x.get(), y: y.get() }))
    .onUpdate((e) => {
      x.set(start.get().x + e.translationX);
      y.set(start.get().y + e.translationY);
    })
    .onEnd(() => void settle(scale.get()));
  const twice = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const on = settle(scale.get() > 1.02 ? 1 : 2.4);
      scheduleOnRN(tell, on);
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }] }));
  return (
    <GestureDetector gesture={Gesture.Race(twice, Gesture.Simultaneous(pinch, pan))}>
      <Animated.View style={[{ width, height, overflow: "hidden" }, style]}>{children}</Animated.View>
    </GestureDetector>
  );
}
