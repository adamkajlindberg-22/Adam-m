import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { lendingRulesOn, saleRulesOn } from "@ljuset/domain";
import { AffordCalculator, BuyCalculator, ChangeCalculator, SaleCalculator, TOLD, type Told } from "@/homes/calculators";
import { Screen } from "@/screen";
import { useWords } from "@/settings";
import { useApp, useNow } from "@/state";
import { Body, Choice, Display, Part } from "@/ui";

const ALL = ["kop", "rad", "salja", "byta"] as const;
type Which = (typeof ALL)[number];

/** Four ways to count, one at a time. "/kalkyler#salja" opens the same one here as on the web. */
export default function Calculators() {
  const { k } = useWords();
  const { portal } = useApp();
  const today = useNow().toISOString().slice(0, 10);
  const params = useLocalSearchParams<{ del?: string; "#"?: string }>();
  const asked = [params.del, params["#"]].find((x): x is Which => ALL.includes(x as Which));
  const [picked, setPicked] = useState<Which>();
  const [told, setTold] = useState<Told>(TOLD);
  const which = picked ?? asked ?? "kop";
  const rates = portal?.guide?.rates;
  const lending = lendingRulesOn(today, rates);
  const homes = portal?.homes ?? [];
  const telling = { rules: saleRulesOn(today, rates), told, onTold: (next: Partial<Told>) => setTold({ ...told, ...next }) };
  return (
    <Screen gap={28}>
      <Part gap={16}>
        <Display size={52} level={1}>
          {k.buy.title}
        </Display>
        <Body lead>{k.buy.text}</Body>
        <Choice hidden label={k.buy.title} value={which} onChange={setPicked} options={ALL.map((x) => ({ value: x, label: k.buy.which[x] }))} />
      </Part>
      {which === "kop" && <BuyCalculator rules={lending} title={k.buy.heading} />}
      {which === "rad" && <AffordCalculator homes={homes} rules={lending} onOpen={(h) => router.push({ pathname: "/bostader/[slug]", params: { slug: h.slug, del: "money" } })} />}
      {which === "salja" && <SaleCalculator {...telling} />}
      {which === "byta" && <ChangeCalculator homes={homes} lending={lending} {...telling} />}
    </Screen>
  );
}
