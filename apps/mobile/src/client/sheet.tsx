import { router } from "expo-router";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme, useWords } from "@/settings";
import { gutter, measure } from "@/theme";
import { IconButton } from "@/ui";

export const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** A page that lies on top of the others, and goes away again. */
export function Sheet({ children }: { children: ReactNode }) {
  const t = useTheme();
  const { a } = useWords();
  const { top, bottom } = useSafeAreaInsets();
  const ios = process.env.EXPO_OS === "ios";
  return (
    <KeyboardAvoidingView behavior={ios ? "padding" : undefined} style={{ flex: 1, backgroundColor: t.ground }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 24, paddingHorizontal: gutter, paddingTop: 72 + (ios ? 0 : top), paddingBottom: 48 + bottom, width: "100%", maxWidth: measure, alignSelf: "center" }}>
        {children}
      </ScrollView>
      <View style={{ position: "absolute", top: 8 + (ios ? 0 : top), right: 8 }}>
        <IconButton name="close" label={a.scan.close} onPress={back} />
      </View>
    </KeyboardAvoidingView>
  );
}
