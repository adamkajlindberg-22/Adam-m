import { InstrumentSans_400Regular, InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans";
import { InstrumentSerif_400Regular } from "@expo-google-fonts/instrument-serif";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Pressable, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { otherLocale } from "@ljuset/i18n";
import { PortalProvider } from "@/portal";
import { SettingsProvider, useSettings, useTheme, useWords } from "@/settings";
import { type } from "@/theme";

export default function Layout() {
  return (
    <SettingsProvider>
      <Screens />
    </SettingsProvider>
  );
}

function Screens() {
  const t = useTheme();
  const { say } = useWords();
  const [ready, failed] = useFonts({ InstrumentSerif_400Regular, InstrumentSans_400Regular, InstrumentSans_600SemiBold });
  if (!ready && !failed) return null;
  return (
    <PortalProvider>
      <StatusBar style={t.scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: t.ground },
          headerStyle: { backgroundColor: t.ground },
          headerTintColor: t.ink,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: type.display, fontSize: 24 },
          headerBackButtonDisplayMode: "minimal",
        }}
      >
        <Stack.Screen name="index" options={{ title: say.brand, headerRight: () => <Switches /> }} />
        <Stack.Screen name="bostader/[slug]" options={{ title: "", headerTransparent: true, headerStyle: { backgroundColor: "transparent" }, headerTintColor: "#fff" }} />
      </Stack>
    </PortalProvider>
  );
}

const SUN = "M12 7.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4";
const MOON = "M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z";

/** Language and light, one tap each. A long press on the light gives it back to the sun. */
function Switches() {
  const t = useTheme();
  const { say, locale } = useWords();
  const { change } = useSettings();
  const dark = t.scheme === "dark";
  const box = { width: 44, height: 44, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View style={{ flexDirection: "row" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={say.language.label} style={box} onPress={() => change({ locale: otherLocale(locale) })}>
        <Text style={{ fontFamily: type.strong, fontSize: 16, color: t.ink }}>{say.language.short}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={dark ? say.appearance.toLight : say.appearance.toDark} accessibilityHint={say.appearance.hold} style={box} onPress={() => change({ appearance: dark ? "light" : "dark" })} onLongPress={() => change({ appearance: "auto" })}>
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={t.ink} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <Path d={dark ? SUN : MOON} />
        </Svg>
      </Pressable>
    </View>
  );
}
