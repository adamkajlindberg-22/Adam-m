import "@/crypto";
import { InstrumentSans_400Regular } from "@expo-google-fonts/instrument-sans/400Regular";
import { InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans/600SemiBold";
import { InstrumentSerif_400Regular } from "@expo-google-fonts/instrument-serif/400Regular";
import { useFonts } from "expo-font";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import * as SplashScreen from "expo-splash-screen";
import { Stack } from "expo-router/stack";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Notifications } from "@/phone/notifications";
import { OpenedWith } from "@/phone/opened-with";
import { SettingsProvider, useTheme, useWords } from "@/settings";
import { NowProvider, PocketProvider, useApp } from "@/state";
import { type } from "@/theme";
import { KeepWidget } from "@/widgets/keep";

void SplashScreen.preventAutoHideAsync();
export const unstable_settings = { initialRouteName: "(tabs)" };

export default function Layout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SettingsProvider>
        <PocketProvider>
          <NowProvider>
            <Screens />
          </NowProvider>
        </PocketProvider>
      </SettingsProvider>
    </GestureHandlerRootView>
  );
}

function Screens() {
  const t = useTheme();
  const { a, t: c, w, say } = useWords();
  const { ready } = useApp();
  const [fonts, failed] = useFonts({ InstrumentSerif_400Regular, InstrumentSans_400Regular, InstrumentSans_600SemiBold });
  const go = ready && (fonts || !!failed);
  // The first thing anyone sees is their own page in the right light, never an empty one.
  useEffect(() => void (go && SplashScreen.hideAsync()), [go]);
  if (!go) return null;
  const base = t.scheme === "dark" ? DarkTheme : DefaultTheme;
  const sheet = { presentation: "modal", headerShown: false } as const;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, primary: t.action, background: t.ground, card: t.ground, text: t.ink, border: t.line } }}>
      <StatusBar style={t.scheme === "dark" ? "light" : "dark"} />
      <Notifications />
      <OpenedWith />
      <KeepWidget />
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: t.ground },
          headerStyle: { backgroundColor: t.ground },
          headerTintColor: t.ink,
          headerShadowVisible: false,
          headerTitleStyle: { fontFamily: type.display, fontSize: 22 },
          headerBackButtonDisplayMode: "minimal",
          title: "",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: say.brand }} />
        <Stack.Screen name="bostader/[slug]" options={{ headerTransparent: true, headerStyle: { backgroundColor: "transparent" }, headerTintColor: "#fff" }} />
        <Stack.Screen name="visningspass/[id]" options={{ title: c.pass.title }} />
        <Stack.Screen name="forsaljning" options={{ title: w.sale.title }} />
        <Stack.Screen name="vardeboken" options={{ title: w.book.title }} />
        <Stack.Screen name="presentation" options={{ title: w.presentation.title }} />
        <Stack.Screen name="kalkyler" options={{ title: "" }} />
        <Stack.Screen name="sa-gar-det-till" options={{ title: "" }} />
        <Stack.Screen name="integritet" options={{ title: say.footer.privacy }} />
        <Stack.Screen name="logga-in" options={sheet} />
        <Stack.Screen name="begar-tilltrade" options={sheet} />
        <Stack.Screen name="skanna" options={{ presentation: "fullScreenModal", headerShown: false, title: a.scan.title }} />
        <Stack.Screen name="nyckel/[code]" options={{ headerShown: false, animation: "fade", gestureEnabled: false }} />
      </Stack>
    </ThemeProvider>
  );
}
