import { Image } from "expo-image";
import type { ReactNode } from "react";
import { Pressable, Text, View, type StyleProp, type TextStyle, type ImageStyle } from "react-native";
import type { Picture } from "@ljuset/domain";
import { pictureSource } from "./portal";
import { useTheme, useWords } from "./settings";
import { gutter, type } from "./theme";

export function Display({ children, size = 40, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[{ fontFamily: type.display, fontSize: size, lineHeight: size, letterSpacing: -size * 0.015, color: t.ink }, style]}>
      {children}
    </Text>
  );
}

export function Body({ children, soft, strong, style }: { children: ReactNode; soft?: boolean; strong?: boolean; style?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return <Text style={[{ fontFamily: strong ? type.strong : type.text, fontSize: 17, lineHeight: 26, color: soft ? t.inkSoft : t.ink, fontVariant: ["tabular-nums"] }, style]}>{children}</Text>;
}

/** The fonts have no ², so the two is set small and raised, as on the web. */
export function Area({ value }: { value: number }) {
  const { format } = useWords();
  return (
    <Body>
      {format.decimal(value)}&nbsp;m<Text style={{ fontSize: 11, lineHeight: 12 }}>2</Text>
    </Body>
  );
}

export function Photo({ picture, width, style, decorative }: { picture: Picture; width: number; style?: StyleProp<ImageStyle>; decorative?: boolean }) {
  return (
    <Image
      source={pictureSource(picture, width)}
      placeholder={picture.blur ? { uri: picture.blur } : undefined}
      placeholderContentFit="cover"
      contentFit="cover"
      transition={240}
      accessible={!decorative}
      accessibilityLabel={decorative ? undefined : picture.alt}
      style={[{ aspectRatio: picture.width / picture.height, width: "100%" }, style]}
    />
  );
}

export function Action({ label, onPress }: { label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ minHeight: 52, justifyContent: "center", paddingHorizontal: 28, alignSelf: "flex-start", backgroundColor: pressed ? t.actionHover : t.action })}>
      <Text style={{ fontFamily: type.strong, fontSize: 17, color: t.onAction }}>{label}</Text>
    </Pressable>
  );
}

export function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <View style={{ flex: 1, justifyContent: "flex-end", gap: 16, padding: gutter, paddingBottom: 64 }}>
      <Display size={48}>{title}</Display>
      <Body>{text}</Body>
      {children}
    </View>
  );
}
