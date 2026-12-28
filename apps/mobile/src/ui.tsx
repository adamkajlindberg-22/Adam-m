import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useId, useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from "react-native";
import Animated, { cubicBezier, type CSSTransitionProperties } from "react-native-reanimated";
import { useTheme, useWords } from "./settings";
import { easeOut, gutter, measure, system, type } from "./theme";

/** The clock and the battery in white, for as long as a page with something dark at its top is the one in front. */
export const WhiteClock = () => (useIsFocused() ? <StatusBar style="light" /> : null);

/** Android cuts off what reaches below the line, such as the tail of a g, so there is room for it that takes no place. */
const tail = (size: number) => (Platform.OS === "android" ? { paddingBottom: Math.ceil(size * 0.16), marginBottom: -Math.ceil(size * 0.16) } : undefined);
export function Display({ children, size = 40, style, level = 2, ref }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle>; level?: 1 | 2 | 3; ref?: Ref<ComponentRef<typeof Text>> }) {
  const t = useTheme();
  return (
    <Text ref={ref} accessibilityRole="header" aria-level={level} style={[{ fontFamily: type.display, fontSize: size, lineHeight: Math.round(size * 1.06), letterSpacing: -size * 0.012, color: t.ink }, tail(size), style]}>
      {children}
    </Text>
  );
}

export function Body({ children, soft, strong, lead, small, style, lines, live, alert, select }: { children: ReactNode; soft?: boolean; strong?: boolean; lead?: boolean; small?: boolean; style?: StyleProp<TextStyle>; lines?: number; live?: boolean; alert?: boolean; select?: boolean }) {
  const t = useTheme();
  const size = lead ? 20 : small ? 15 : 17;
  return (
    <Text
      numberOfLines={lines}
      selectable={select}
      accessibilityLiveRegion={live || alert ? "polite" : undefined}
      role={alert ? "alert" : undefined}
      style={[{ fontFamily: strong ? type.strong : type.text, fontSize: size, lineHeight: Math.round(size * 1.5), color: alert ? t.error : soft ? t.inkSoft : t.ink, fontVariant: ["tabular-nums"] }, style]}
    >
      {children}
    </Text>
  );
}

/** The fonts have no ², so that one sign comes from the phone. */
export function Area({ value, strong, soft }: { value: number; strong?: boolean; soft?: boolean }) {
  const { format } = useWords();
  return (
    <Body strong={strong} soft={soft}>
      {format.decimal(value)}
      {"\u00a0"}m<Text style={{ fontFamily: system }}>²</Text>
    </Body>
  );
}

const pressing: CSSTransitionProperties = { transitionProperty: ["transform", "opacity"], transitionDuration: 130, transitionTimingFunction: cubicBezier(...easeOut) };
/** Everything that can be pressed gives way a little under the finger, before it does what it says. */
export function Press({ children, style, wide, ...props }: Omit<PressableProps, "children" | "style"> & { children: ReactNode; style?: StyleProp<ViewStyle>; wide?: boolean }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable accessibilityRole="button" pressRetentionOffset={16} {...props} onPressIn={(e) => (setDown(true), props.onPressIn?.(e))} onPressOut={(e) => (setDown(false), props.onPressOut?.(e))}>
      <Animated.View style={[{ transform: [{ scale: down ? (wide ? 0.99 : 0.97) : 1 }], opacity: props.disabled ? 0.55 : 1 }, pressing, style]}>{children}</Animated.View>
    </Pressable>
  );
}

interface ButtonProps extends Omit<PressableProps, "children" | "style"> {
  label: string;
  busy?: boolean;
  icon?: IconName;
}
const label = { fontFamily: type.strong, fontSize: 17, lineHeight: 24, flexShrink: 1 } as const;
/** The one thing to do on a screen. */
export function Action({ label: text, busy, icon, disabled, ...props }: ButtonProps) {
  const t = useTheme();
  return (
    <Press disabled={disabled || busy} accessibilityState={{ busy: !!busy, disabled: !!(disabled || busy) }} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 24, paddingVertical: 12, alignSelf: "flex-start", backgroundColor: t.action }} {...props}>
      {icon && <Icon name={icon} color={t.onAction} />}
      <Text style={[label, { color: t.onAction }]}>{text}</Text>
      {busy && <ActivityIndicator color={t.onAction} />}
    </Press>
  );
}
/** Something else to do. */
export function Second({ label: text, busy, icon, disabled, ...props }: ButtonProps) {
  const t = useTheme();
  return (
    <Press disabled={disabled || busy} accessibilityState={{ busy: !!busy, disabled: !!(disabled || busy) }} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 10, alignSelf: "flex-start", borderWidth: 1, borderColor: t.ink }} {...props}>
      {icon && <Icon name={icon} />}
      <Text style={[label, { color: t.ink }]}>{text}</Text>
      {busy && <ActivityIndicator color={t.ink} />}
    </Press>
  );
}
/** A way to somewhere else, or something small. */
export function Quiet({ label: text, icon, more, ...props }: ButtonProps & { more?: string }) {
  const t = useTheme();
  return (
    <Press accessibilityLabel={more ? `${text}: ${more}` : undefined} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }} {...props}>
      {icon && <Icon name={icon} size={20} />}
      <Text style={[label, { color: t.ink, textDecorationLine: "underline", textDecorationColor: t.accent }]}>{text}</Text>
    </Press>
  );
}

/* ---- Icons ---- */

const ICONS = {
  home: { ios: "house", android: "home", web: "home" },
  scan: { ios: "qrcode.viewfinder", android: "qr_code_scanner", web: "qr_code_scanner" },
  key: { ios: "key", android: "key", web: "key" },
  ask: { ios: "text.bubble", android: "chat_bubble", web: "chat_bubble" },
  person: { ios: "person", android: "person", web: "person" },
  heart: { ios: "heart", android: "favorite", web: "favorite" },
  hearted: { ios: "heart.fill", android: "heart_check", web: "heart_check" },
  camera: { ios: "camera", android: "photo_camera", web: "photo_camera" },
  pictures: { ios: "photo.on.rectangle", android: "photo_library", web: "photo_library" },
  calendar: { ios: "calendar.badge.plus", android: "calendar_add_on", web: "calendar_add_on" },
  close: { ios: "xmark", android: "close", web: "close" },
  play: { ios: "play.fill", android: "play_arrow", web: "play_arrow" },
  pause: { ios: "pause.fill", android: "pause", web: "pause" },
  route: { ios: "arrow.triangle.turn.up.right.diamond", android: "directions", web: "directions" },
  phone: { ios: "phone", android: "call", web: "call" },
  mail: { ios: "envelope", android: "mail", web: "mail" },
  share: { ios: "square.and.arrow.up", android: "share", web: "share" },
  send: { ios: "arrow.up", android: "arrow_upward", web: "arrow_upward" },
  stop: { ios: "stop.fill", android: "stop", web: "stop" },
  file: { ios: "doc", android: "description", web: "description" },
  bell: { ios: "bell", android: "notifications", web: "notifications" },
  down: { ios: "chevron.down", android: "keyboard_arrow_down", web: "keyboard_arrow_down" },
  check: { ios: "checkmark", android: "check", web: "check" },
  offline: { ios: "wifi.slash", android: "wifi_off", web: "wifi_off" },
} satisfies Record<string, Exclude<SymbolViewProps["name"], string>>;
export type IconName = keyof typeof ICONS;
export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return <SymbolView name={ICONS[name]} size={size} tintColor={color ?? t.ink} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }} />;
}
export function IconButton({ name, label: text, color, size = 24, style, ...props }: Omit<PressableProps, "children" | "style"> & { name: IconName; label: string; color?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Press accessibilityLabel={text} style={[{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }, style]} {...props}>
      <Icon name={name} size={size} color={color} />
    </Press>
  );
}

/* ---- Forms ---- */

export function Field({ label: text, hint, error, more, style, ref, ...props }: TextInputProps & { label: string; hint?: string; error?: string; more?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const t = useTheme();
  const [on, setOn] = useState(false);
  const id = useId();
  return (
    <View style={{ gap: 6 }}>
      <Body strong small>
        <Text nativeID={id}>{text}</Text>
        {more ? <Text style={{ fontFamily: type.text, color: t.inkSoft }}> {more}</Text> : null}
      </Body>
      <TextInput
        ref={ref}
        accessibilityLabel={[text, more, error].filter(Boolean).join(". ")}
        aria-invalid={!!error || undefined}
        placeholder={hint}
        placeholderTextColor={t.inkSoft}
        {...props}
        onFocus={(e) => (setOn(true), props.onFocus?.(e))}
        onBlur={(e) => (setOn(false), props.onBlur?.(e))}
        style={[
          { minHeight: props.multiline ? 104 : 52, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: t.raised, borderWidth: 1, borderBottomWidth: 2, borderColor: error ? t.error : on ? t.ink : t.line, borderBottomColor: error ? t.error : on ? t.ink : t.inkSoft, color: t.ink, fontFamily: type.text, fontSize: 17, fontVariant: ["tabular-nums"], textAlignVertical: props.multiline ? "top" : "center" },
          process.env.EXPO_OS === "web" ? ({ outlineStyle: "none" } as object) : undefined,
          style,
        ]}
      />
      {error ? <Body small alert>{error}</Body> : null}
    </View>
  );
}

/** A box to tick, or with `one` the ring of a choice where only one can be right. The whole row can be pressed. */
export function Check({ label: text, note, value, onChange, disabled, one }: { one?: boolean; label: string; note?: string; value: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Press wide disabled={disabled} accessibilityRole={one ? "radio" : "checkbox"} accessibilityState={{ checked: value, disabled: !!disabled }} aria-checked={value} accessibilityLabel={[text, note].filter(Boolean).join(". ")} onPress={() => onChange(!value)} style={{ flexDirection: "row", gap: 14, paddingVertical: 11, minHeight: 48 }}>
      {one ? (
        <View style={{ width: 24, height: 24, marginTop: 1, borderRadius: 12, borderWidth: 1.5, borderColor: t.ink, alignItems: "center", justifyContent: "center" }}>{value && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: t.ink }} />}</View>
      ) : (
        <View style={{ width: 24, height: 24, marginTop: 1, borderWidth: 1.5, borderColor: t.ink, backgroundColor: value ? t.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{value && <Icon name="check" size={16} color={t.ground} />}</View>
      )}
      <View style={{ flex: 1 }}>
        <Body>{text}</Body>
        {note ? (
          <Body small soft>
            {note}
          </Body>
        ) : null}
      </View>
    </Press>
  );
}

/** One of a few. */
export function Choice<T extends string | number>({ label: text, options, value, onChange, hidden }: { label: string; options: readonly { value: T; label: string }[]; value: T | undefined; onChange: (v: T) => void; hidden?: boolean }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={text} style={{ gap: 8 }}>
      {!hidden && (
        <Body strong small>
          {text}
        </Body>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Press key={String(o.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: on ? t.ink : t.inkSoft, backgroundColor: on ? t.ink : "transparent" }}>
              <Text style={{ fontFamily: on ? type.strong : type.text, fontSize: 16, lineHeight: 22, color: on ? t.ground : t.ink }}>{o.label}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/* ---- Pages ---- */

/** A part of a page: a heading, what belongs to it, and air. */
export function Part({ title, children, size = 34, style, gap = 16 }: { title?: ReactNode; children?: ReactNode; size?: number; style?: StyleProp<ViewStyle>; gap?: number }) {
  return (
    <View style={[{ paddingHorizontal: gutter, gap, width: "100%", maxWidth: measure + gutter * 2, alignSelf: "center" }, style]}>
      {title ? <Display size={size}>{title}</Display> : null}
      {children}
    </View>
  );
}
/** A fact and what it is. Missing when nobody knows. */
export function Row({ label: text, children, below }: { label: string; children?: ReactNode; below?: ReactNode }) {
  const t = useTheme();
  if (children === undefined || children === null || children === false || children === 0 || children === "") return null;
  const plain = typeof children === "string" || typeof children === "number";
  return (
    <View accessible={plain && !below} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: t.line, gap: 4 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", columnGap: 20, flexWrap: "wrap" }}>
        <Body soft>{text}</Body>
        <View style={{ flexShrink: 1 }}>{plain ? <Body select>{children}</Body> : children}</View>
      </View>
      {below}
    </View>
  );
}
export const Line = () => <View style={{ height: 1, backgroundColor: useTheme().line }} />;

/** A field in the evening light, from edge to edge. */
export function Dark({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.ground, paddingVertical: 48 }}>
      <View style={{ paddingHorizontal: gutter, gap: 20, width: "100%", maxWidth: measure + gutter * 2, alignSelf: "center" }}>{children}</View>
    </View>
  );
}
/** What there is to say when there is nothing to show. */
export function Notice({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <View style={{ gap: 16, padding: gutter, paddingVertical: 48, width: "100%", maxWidth: measure, alignSelf: "center" }}>
      <Display size={44} level={1}>
        {title}
      </Display>
      {text ? <Body lead>{text}</Body> : null}
      {children}
    </View>
  );
}
export function Loading() {
  const t = useTheme();
  const { say } = useWords();
  return (
    <View style={{ flex: 1, minHeight: 240, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={t.ink} accessibilityLabel={say.loading} />
    </View>
  );
}
/** Asks once more before something that cannot be taken back. */
export function Sure({ text, yes, no, onYes, onNo, busy }: { text: string; yes: string; no: string; onYes: () => void; onNo: () => void; busy?: boolean }) {
  const t = useTheme();
  return (
    <View style={{ gap: 12, padding: 16, borderWidth: 1, borderColor: t.error }}>
      <Body live>{text}</Body>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <Second label={yes} busy={busy} onPress={onYes} />
        <Quiet label={no} onPress={onNo} />
      </View>
    </View>
  );
}
