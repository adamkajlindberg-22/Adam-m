import { router, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { Linking } from "react-native";
import { hrefOfLink } from "./links";

let asked = false;
/**
 * On Android the router waits 150 ms to hear which address the app was opened with, and then shows the first page. A slow
 * phone that starts from a QR code needs longer, so the address is asked for once more, without a limit.
 */
export function OpenedWith() {
  const path = usePathname();
  const at = useRef(path);
  useEffect(() => void (at.current = path), [path]);
  useEffect(() => {
    if (process.env.EXPO_OS !== "android" || asked) return;
    asked = true;
    void Linking.getInitialURL().then(
      (url) => {
        const to = url ? hrefOfLink(url) : "/";
        if (to !== "/" && at.current === "/") router.push(to);
      },
      () => {},
    );
  }, []);
  return null;
}
