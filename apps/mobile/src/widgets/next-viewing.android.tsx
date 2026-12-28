import { Column, Text } from "@expo/ui/jetpack-compose";
import { background, fillMaxSize, paddingAll } from "@expo/ui/jetpack-compose/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";
import type { Shown } from "./shown";

/** Nothing outside this function exists where it runs, so every word and colour comes in or is written in it. */
const NextViewing = (props: Shown, environment: WidgetEnvironment) => {
  "widget";
  const dark = environment.colorScheme === "dark";
  const ink = dark ? "#E6ECEE" : "#10201C";
  return (
    <Column verticalArrangement="bottom" modifiers={[fillMaxSize(), background(dark ? "#10201C" : "#E6ECEE"), paddingAll(16)]}>
      <Text color={dark ? "#AFBDB9" : "#435350"} style={{ fontSize: 14 }}>
        {props.when}
      </Text>
      <Text color={ink} style={{ fontSize: 22, fontFamily: "serif" }}>
        {props.title}
      </Text>
      {props.time ? (
        <Text color={ink} style={{ fontSize: 16, fontWeight: "600" }}>
          {props.time}
        </Text>
      ) : null}
    </Column>
  );
};
export const widget = createWidget("NextViewing", NextViewing, { when: "Ljuset hemma", title: "Ingen visning anmäld", time: "", url: "ljusethemma:///visning" });
/** Android has no plan ahead for a widget. It is put right the next time the app is open. */
export const show = (now: Shown, _after: { at: Date; shown: Shown }[]) => widget.updateSnapshot(now);
