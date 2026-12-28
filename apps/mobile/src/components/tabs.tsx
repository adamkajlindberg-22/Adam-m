import { NativeTabs } from "expo-router/unstable-native-tabs";
import { useTheme, useWords } from "@/settings";
import { type } from "@/theme";

/** The phone's own bar. Tabs lie beside each other, so nothing slides between them. */
export function Tabs() {
  const t = useTheme();
  const { a } = useWords();
  return (
    <NativeTabs
      backgroundColor={process.env.EXPO_OS === "android" ? t.ground : undefined}
      indicatorColor={t.raised}
      tintColor={t.scheme === "dark" ? t.accent : t.action}
      iconColor={{ default: t.inkSoft, selected: t.scheme === "dark" ? t.accent : t.action }}
      labelStyle={{ default: { fontFamily: type.text, color: t.inkSoft }, selected: { fontFamily: type.strong, color: t.ink } }}
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} md="home" />
        <NativeTabs.Trigger.Label>{a.tabs.homes}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="visning">
        <NativeTabs.Trigger.Icon sf="qrcode.viewfinder" md="qr_code_scanner" />
        <NativeTabs.Trigger.Label>{a.tabs.viewing}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mitt-rum">
        <NativeTabs.Trigger.Icon sf={{ default: "key", selected: "key.fill" }} md="key" />
        <NativeTabs.Trigger.Label>{a.tabs.room}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="fraga">
        <NativeTabs.Trigger.Icon sf={{ default: "text.bubble", selected: "text.bubble.fill" }} md="chat_bubble" />
        <NativeTabs.Trigger.Label>{a.tabs.ask}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="konto">
        <NativeTabs.Trigger.Icon sf={{ default: "person", selected: "person.fill" }} md="person" />
        <NativeTabs.Trigger.Label>{a.tabs.account}</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
