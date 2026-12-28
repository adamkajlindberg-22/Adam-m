import { Text, VStack } from "@expo/ui/swift-ui";
import { containerBackground, font, foregroundStyle, frame, lineLimit, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { Shown } from "./shown";

/** Nothing outside this function exists where it runs, so every word and colour comes in or is written in it. */
const NextViewing = (props: Shown, environment: WidgetEnvironment) => {
  "widget";
  const lock = environment.widgetFamily === "accessoryRectangular";
  const dark = environment.colorScheme === "dark";
  const ink = dark ? "#E6ECEE" : "#10201C";
  const soft = dark ? "#AFBDB9" : "#435350";
  return (
    <VStack alignment="leading" spacing={lock ? 1 : 4} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: lock ? "leading" : "bottomLeading" }), containerBackground(dark ? "#10201C" : "#E6ECEE", "widget"), widgetURL(props.url)]}>
      <Text modifiers={[font({ size: lock ? 12 : 13 }), foregroundStyle(soft), lineLimit(1)]}>{props.when}</Text>
      <Text modifiers={[font({ size: lock ? 15 : 22, design: "serif" }), foregroundStyle(ink), lineLimit(2)]}>{props.title}</Text>
      {props.time ? <Text modifiers={[font({ size: lock ? 12 : 15, weight: "semibold" }), foregroundStyle(ink), lineLimit(1)]}>{props.time}</Text> : null}
    </VStack>
  );
};
export const widget = createWidget("NextViewing", NextViewing, { when: "Ljuset hemma", title: "Ingen visning anmäld", time: "", url: "ljusethemma:///visning" });
/** What is shown until a day has passed, and what comes after. */
export const show = (now: Shown, after: { at: Date; shown: Shown }[]) => widget.updateTimeline([{ date: new Date(), props: now }, ...after.map((a) => ({ date: a.at, props: a.shown }))]);
