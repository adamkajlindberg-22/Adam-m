import { CameraView, useCameraPermissions } from "expo-camera";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { back } from "@/client/sheet";
import { AppError } from "@/gateway/gateway";
import { DEMO_CODES } from "@/gateway/demo-codes";
import { gateway, isDemo } from "@/gateway";
import { codeIn } from "@/phone/links";
import { Night, useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { gutter } from "@/theme";
import { Action, Body, Display, IconButton, Quiet, Second, WhiteClock } from "@/ui";

export default function Scan() {
  return (
    <Night>
      <WhiteClock />
      <Reader />
    </Night>
  );
}

/** Reads the code in the hall. The picture never leaves the lens: only the code in it is looked at. */
function Reader() {
  const t = useTheme();
  const { a, locale } = useWords();
  const insets = useSafeAreaInsets();
  const { person } = useMe();
  const [leave, ask] = useCameraPermissions();
  const [said, setSaid] = useState<"wrong" | "later" | "closed">();
  const busy = useRef(false);

  async function read(text: string) {
    if (busy.current || said === "later") return;
    const code = codeIn(text);
    if (!code) return setSaid("wrong");
    busy.current = true;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      // Asked first, so that whoever stands in a stairwell without signal hears about it here and not behind a door that never opens.
      await gateway.look(code, locale);
      router.replace({ pathname: "/nyckel/[code]", params: { code } });
    } catch (e) {
      const lost = e instanceof AppError && e.code === "network";
      if (!lost) router.replace({ pathname: "/nyckel/[code]", params: { code } });
      else if (person) {
        pocket.do({ do: "check-in-later", code });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setSaid("later");
      } else {
        setSaid("closed");
        busy.current = false;
      }
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: t.ground }}>
      {leave?.granted && said !== "later" && <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={({ data }) => void read(data)} accessibilityLabel={a.scan.text} />}
      {leave?.granted && said !== "later" && (
        <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 180, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 240, height: 240, borderWidth: 2, borderColor: t.accent }} />
        </View>
      )}
      <View style={{ position: leave?.granted && said !== "later" ? "absolute" : "relative", flex: leave?.granted && said !== "later" ? undefined : 1, left: 0, right: 0, bottom: 0, justifyContent: "flex-end", gap: 16, padding: gutter, paddingBottom: insets.bottom + 32, backgroundColor: `${t.ground}F2` }}>
        {leave?.granted ? (
          <>
            <Display size={36} level={1}>
              {a.scan.title}
            </Display>
            <Body lead live>
              {said ? a.scan[said] : a.scan.text}
            </Body>
            {said === "later" && <Action label={a.viewing.notes} onPress={() => router.dismissTo("/visning")} />}
          </>
        ) : leave && !leave.canAskAgain ? (
          <>
            <Display size={36} level={1}>
              {a.scan.denied.title}
            </Display>
            <Body lead>{a.scan.denied.text}</Body>
            <Second label={a.scan.denied.go} onPress={() => void Linking.openSettings()} />
          </>
        ) : (
          <>
            <Display size={36} level={1}>
              {a.scan.allow.title}
            </Display>
            <Body lead>{a.scan.allow.text}</Body>
            <Action label={a.scan.allow.go} onPress={() => void ask()} />
          </>
        )}
        {isDemo && <Quiet label={DEMO_CODES.label} onPress={() => void read(DEMO_CODES.viewing)} />}
      </View>
      <View style={{ position: "absolute", top: insets.top + 8, right: 8 }}>
        <IconButton name="close" label={a.scan.close} color="#fff" style={{ backgroundColor: "#10201CB3" }} onPress={back} />
      </View>
    </View>
  );
}
