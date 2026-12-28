import Constants from "expo-constants";
import * as Notify from "expo-notifications";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { hrefOf } from "./links";

/** The server speaks to this channel on Android. */
const CHANNEL = "adam";
const ANDROID = process.env.EXPO_OS === "android";

Notify.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) });

async function tellPortal(): Promise<boolean> {
  const { data } = await Notify.getDevicePushTokenAsync();
  await pocket.keepPhone({ token: String(data), platform: ANDROID ? "android" : "ios" });
  return true;
}

/** Whether this phone may be told things. `ask` puts the phone's own question, once the client has said yes to ours. */
export function useNotices() {
  const { a } = useWords();
  const [state, setState] = useState<"unknown" | "ask" | "on" | "off">("unknown");
  const [failed, setFailed] = useState(false);
  const look = useCallback(async () => {
    const { granted, canAskAgain } = await Notify.getPermissionsAsync();
    setState(granted ? "on" : canAskAgain ? "ask" : "off");
  }, []);
  useEffect(() => {
    void look();
    const back = AppState.addEventListener("change", (s) => s === "active" && void look());
    return () => back.remove();
  }, [look]);
  const ask = async () => {
    setFailed(false);
    // Android wants to know what the notices are called before it asks about them.
    if (ANDROID) await Notify.setNotificationChannelAsync(CHANNEL, { name: a.notices.channel, importance: Notify.AndroidImportance.DEFAULT, lockscreenVisibility: Notify.AndroidNotificationVisibility.PRIVATE });
    const { granted } = await Notify.requestPermissionsAsync();
    await look();
    if (granted) await tellPortal().then(() => pocket.refresh()).catch(() => setFailed(true));
    return granted;
  };
  return { state, failed, ask };
}

/** Follows a notice to the page it is about, and lets the portal know when the phone has got a new address. */
export function Notifications() {
  const { person } = useMe();
  const { a } = useWords();
  const response = Notify.useLastNotificationResponse();
  const id = person?.id;
  useEffect(() => {
    const url = response?.actionIdentifier === Notify.DEFAULT_ACTION_IDENTIFIER ? response.notification.request.content.data?.url : undefined;
    if (typeof url !== "string") return;
    void pocket.refresh();
    router.navigate(hrefOf(url));
    Notify.clearLastNotificationResponse();
  }, [response]);
  useEffect(() => {
    if (!id) return;
    if (ANDROID) void Notify.setNotificationChannelAsync(CHANNEL, { name: a.notices.channel, importance: Notify.AndroidImportance.DEFAULT, lockscreenVisibility: Notify.AndroidNotificationVisibility.PRIVATE });
    // The phone can get a new address at any time, such as after it was restored.
    const again = () => void Notify.getPermissionsAsync().then(({ granted }) => (granted ? tellPortal() : false)).catch(() => {});
    again();
    const moved = Notify.addPushTokenListener(again);
    const came = Notify.addNotificationReceivedListener(() => void pocket.refresh());
    return () => {
      moved.remove();
      came.remove();
    };
  }, [id, a]);
  return null;
}
export const version = Constants.expoConfig?.version ?? "";
