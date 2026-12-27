import { InstrumentSans_400Regular, InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans";
import { InstrumentSerif_400Regular } from "@expo-google-fonts/instrument-serif";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { sv } from "@ljuset/i18n";
import { PortalProvider } from "@/portal";
import { type, useTheme } from "@/theme";

export default function Layout() {
  const t = useTheme();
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
        <Stack.Screen name="index" options={{ title: sv.brand }} />
        <Stack.Screen name="bostader/[slug]" options={{ title: "", headerTransparent: true, headerStyle: { backgroundColor: "transparent" }, headerTintColor: "#fff" }} />
      </Stack>
    </PortalProvider>
  );
}
