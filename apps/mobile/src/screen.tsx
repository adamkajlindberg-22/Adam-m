import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { KeyboardAvoidingView, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, useWords } from "./settings";
import { pocket, useApp } from "./state";
import { gutter, measure } from "./theme";
import { Body, Icon, Quiet } from "./ui";

/** Whether iOS finds room for the clock and the bars by itself. Elsewhere the page makes room. */
const auto = process.env.EXPO_OS === "ios";
/** How much room to leave at the top. A page in a tab has no header of its own to keep it clear of the clock. */
export function useTop(tab?: boolean) {
  const { top } = useSafeAreaInsets();
  return auto || !tab ? 0 : top;
}

export function Screen({ children, tab, refresh, ref, gap = 56 }: { children: ReactNode; tab?: boolean; refresh?: boolean; ref?: Ref<ComponentRef<typeof ScrollView>>; gap?: number }) {
  const t = useTheme();
  const top = useTop(tab);
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={auto ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.ground }}>
      <ScrollView
        ref={ref}
        // In a browser a page of nothing but text could otherwise not be scrolled with the keyboard.
        tabIndex={process.env.EXPO_OS === "web" ? 0 : undefined}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={{ gap, paddingTop: top + 12, paddingBottom: 64 + (auto ? 0 : bottom) }}
        refreshControl={refresh ? <Pull top={top} /> : undefined}
      >
        <Reach />
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Pull({ top = 0, ...props }: { top?: number }) {
  const t = useTheme();
  const [pulling, setPulling] = useState(false);
  return (
    <RefreshControl
      {...props}
      refreshing={pulling}
      tintColor={t.ink}
      colors={[t.action]}
      progressViewOffset={top}
      onRefresh={() => {
        setPulling(true);
        void pocket.refresh().finally(() => setPulling(false));
      }}
    />
  );
}

/** What the client has to know about the signal: that this is the latest there is, and that nothing they wrote is lost. */
export function Reach() {
  const t = useTheme();
  const { a } = useWords();
  const { online, waiting, refused } = useApp();
  if (online !== false && !refused.length) return null;
  return (
    <View style={{ gap: 12, paddingHorizontal: gutter, width: "100%", maxWidth: measure + gutter * 2, alignSelf: "center" }}>
      {online === false && (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", gap: 12, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: t.line }}>
          <Icon name="offline" />
          <View style={{ flex: 1 }}>
            <Body small>{a.reach.offline}</Body>
            {waiting > 0 && <Body small>{a.reach.waiting(waiting)}</Body>}
          </View>
        </View>
      )}
      {refused.slice(0, 1).map((item) => (
        <View key={item.id} style={{ gap: 4, padding: 16, borderWidth: 1, borderColor: t.error }}>
          <Body strong alert>
            {a.reach.refused.title}
          </Body>
          <Body small>{item.doing.do === "check-in-later" ? a.reach.refused.checkIn : a.reach.refused.other}</Body>
          <Quiet label={a.reach.refused.seen} onPress={() => pocket.seen(item)} />
        </View>
      ))}
    </View>
  );
}
