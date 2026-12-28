import { Tabs as Bar } from "expo-router/js-tabs";
import { useTheme, useWords } from "@/settings";
import { type } from "@/theme";
import { Icon, type IconName } from "@/ui";

/** Stands in for the phone's own bar when the app is tried in a browser. */
export function Tabs() {
  const t = useTheme();
  const { a } = useWords();
  const on = t.scheme === "dark" ? t.accent : t.action;
  const tab = (name: string, title: string, icon: IconName) => <Bar.Screen name={name} options={{ title, tabBarIcon: ({ color }) => <Icon name={icon} size={24} color={color as string} /> }} />;
  return (
    <Bar
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: t.ground },
        tabBarActiveTintColor: on,
        tabBarInactiveTintColor: t.inkSoft,
        tabBarLabelStyle: { fontFamily: type.strong, fontSize: 11, lineHeight: 16 },
        tabBarStyle: { backgroundColor: t.ground, borderTopColor: t.line, height: 74, paddingTop: 4, paddingBottom: 10 },
      }}
    >
      {tab("index", a.tabs.homes, "home")}
      {tab("visning", a.tabs.viewing, "scan")}
      {tab("mitt-rum", a.tabs.room, "key")}
      {tab("fraga", a.tabs.ask, "ask")}
      {tab("konto", a.tabs.account, "person")}
    </Bar>
  );
}
