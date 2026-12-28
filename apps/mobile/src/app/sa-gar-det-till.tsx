import { router, useLocalSearchParams, type Href } from "expo-router";
import { useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { entriesOf, guideOf, type GuideFact, type StepId } from "@ljuset/domain/knowledge";
import { noon } from "@/homes/calculators";
import { Screen } from "@/screen";
import { useTheme, useWords } from "@/settings";
import { useApp } from "@/state";
import { Body, Choice, Display, Part, Press, Quiet, Second } from "@/ui";

const PARTS = ["kopa", "salja"] as const;
type Part_ = (typeof PARTS)[number];

/** A purchase and a sale from the first sum to the day after. It lies in the phone, so it can be read without signal. */
export default function Guide() {
  const t = useTheme();
  const { k, say } = useWords();
  const w = k.guide;
  const { portal } = useApp();
  const guide = useMemo(() => guideOf(entriesOf(portal?.guide)), [portal?.guide]);
  const params = useLocalSearchParams<{ del?: string; "#"?: string }>();
  const asked = [params.del, params["#"]].find((x): x is Part_ => PARTS.includes(x as Part_));
  const [picked, setPicked] = useState<Part_>();
  const open = picked ?? asked ?? "kopa";
  const sums = (del: string): Href => ({ pathname: "/kalkyler", params: { del } });
  /** Where the app can help at a step. */
  const tools: Partial<Record<StepId, Href>> = { money: sums("rad"), see: "/", association: "/", after: "/", value: "/begar-tilltrade?om=valuation", tax: sums("salja"), agree: sums("byta") };
  const phone = portal?.agent?.phone;
  return (
    <Screen gap={36}>
      <Part gap={16}>
        <Display size={52} level={1}>
          {w.title}
        </Display>
        <Body lead>{w.text}</Body>
        <Choice hidden label={w.title} value={open} onChange={setPicked} options={PARTS.map((x) => ({ value: x, label: w.which[x] }))} />
      </Part>
      <Part gap={0}>
        {guide[open === "kopa" ? "buy" : "sell"].map(({ id, facts }, i, all) => (
          <View key={id} style={{ flexDirection: "row", gap: 14 }}>
            {/* The way that is walked, from one number down to the next. */}
            <View style={{ width: 28, alignItems: "center" }} accessible={false} importantForAccessibility="no-hide-descendants">
              <Display size={36}>{i + 1}</Display>
              {i < all.length - 1 && <View style={{ flex: 1, width: 1, marginVertical: 10, backgroundColor: t.accent }} />}
            </View>
            <View style={{ flex: 1, paddingBottom: 40, gap: 10 }}>
              <Display size={34}>{w.steps[id].title}</Display>
              <Body>{w.steps[id].text}</Body>
              {tools[id] && w.steps[id].tool ? <Quiet label={w.steps[id].tool} accessibilityRole="link" onPress={() => (tools[id] === "/" ? router.navigate("/") : router.push(tools[id]!))} /> : null}
              {facts.length > 0 && (
                <View style={{ borderTopWidth: 1, borderColor: t.line }}>
                  {facts.map((f) => (
                    <Fact key={f.id} fact={f} />
                  ))}
                </View>
              )}
            </View>
          </View>
        ))}
      </Part>
      <Part>
        <Display size={34}>{w.ask.title}</Display>
        <Body>{w.ask.text}</Body>
        <Second icon="ask" label={w.ask.go} accessibilityRole="link" onPress={() => router.navigate("/fraga")} />
        {phone && <Quiet icon="phone" label={say.home.viewing.callAdam} accessibilityRole="link" onPress={() => void Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`)} />}
      </Part>
    </Screen>
  );
}

/** One rule: what it says at once, and the rest with its source for whoever wants to read on. */
function Fact({ fact: f }: { fact: GuideFact }) {
  const t = useTheme();
  const { k, format, locale, say } = useWords();
  const w = k.guide;
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderBottomWidth: 1, borderColor: t.line, paddingTop: 14, paddingBottom: open ? 14 : 4 }}>
      <Body strong>{f.title[locale]}</Body>
      <Body>{f.answer[locale]}</Body>
      {open && (
        <View style={{ gap: 8, paddingTop: 8 }}>
          <Body soft>{f.detail[locale]}</Body>
          {f.source && (
            <Press accessibilityRole="link" onPress={() => void Linking.openURL(f.source!.url)} style={{ minHeight: 44, justifyContent: "center" }}>
              <Body small style={{ textDecorationLine: "underline", textDecorationColor: t.accent }}>{`${w.source}: ${f.source.publisher}, ${w.read(format.date(noon(f.source.checkedAt)))}`}</Body>
            </Press>
          )}
        </View>
      )}
      <Quiet label={open ? say.home.less : w.more} more={f.title[locale]} accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(!open)} />
    </View>
  );
}
