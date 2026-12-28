import { useEffect } from "react";
import { useWords } from "@/settings";
import { useApp, useMe, useNow } from "@/state";
import { nextViewing } from "../pocket";
import { show } from "./next-viewing";
import { shownFor } from "./shown";

/** Keeps the home screen telling the truth: when a viewing is booked, moved, cancelled or over, and when someone signs out. */
export function KeepWidget() {
  const { a, format } = useWords();
  const { portal, ready } = useApp();
  const { circle } = useMe();
  const now = useNow();
  const told = JSON.stringify(shownFor(nextViewing(circle, portal, now), a, format));
  useEffect(() => {
    if (!ready) return;
    const { now: first, after } = JSON.parse(told) as ReturnType<typeof shownFor>;
    try {
      show(first, after.map((x) => ({ ...x, at: new Date(x.at) })));
    } catch {
      // A phone without widgets, or a version of the app that was built without them.
    }
  }, [ready, told]);
  return null;
}
