import { router } from "expo-router";
import { useState } from "react";
import { Linking, View } from "react-native";
import { lendingRulesOn, rateOn, reviewAssociation, type Home, type Rate } from "@ljuset/domain";
import { boardQuestions, speech } from "@ljuset/concierge/words";
import { useWords } from "@/settings";
import { Body, Display, Part, Quiet, Row } from "@/ui";
import { BuyCalculator } from "./calculators";

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function Money({ home: h, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const { say, format, k } = useWords();
  const m = say.home.money;
  const extras = h.mandatoryExtras.reduce((sum, e) => sum + e.monthly, 0);
  return (
    <View style={{ gap: 32 }}>
      <Part title={m.title} gap={12}>
        <View>
          <Row label={say.facts.price}>{h.price && format.money(h.price)}</Row>
          <Row label={say.facts.perArea}>{h.price && h.livingArea && format.money(h.price / h.livingArea)}</Row>
          <Row label={say.facts.fee} below={h.feeIncludes ? <Body soft>{capital(h.feeIncludes)}</Body> : undefined}>
            {h.monthlyFee && format.perMonth(h.monthlyFee)}
          </Row>
          {h.mandatoryExtras.map((e) => (
            <Row key={e.label} label={`${m.extras}: ${e.label}`}>
              {format.perMonth(e.monthly)}
            </Row>
          ))}
          <Row label={m.feeWithExtras}>{extras > 0 && h.monthlyFee && format.perMonth(h.monthlyFee + extras)}</Row>
          <Row
            label={m.operating}
            below={
              h.household || h.operatingCostParts?.length || h.operatingCostNote ? (
                <Body soft>{[h.household && `${capital(m.household(h.household))}.`, h.operatingCostParts?.length && `${h.operatingCostParts.map((p) => `${p.label} ${format.money(p.amount)}`).join(", ")}.`, h.operatingCostNote].filter(Boolean).join(" ")}</Body>
              ) : undefined
            }
          >
            {h.operatingCost && format.perYear(h.operatingCost)}
          </Row>
          <Row label={m.netDebt} below={h.netDebt && h.livingArea ? <Body soft>{[m.netDebtPerArea(format.money(h.netDebt / h.livingArea)), h.netDebtNote].filter(Boolean).join(". ")}</Body> : undefined}>
            {h.netDebt && format.money(h.netDebt)}
          </Row>
          <Row label={m.share}>{h.shareInAssociation && format.percent(h.shareInAssociation / 100, 3)}</Row>
        </View>
      </Part>
      <View>
        <BuyCalculator home={h} rules={lendingRulesOn(today, rates)} title={say.home.calculator.title} />
        <Part style={{ paddingTop: 16 }}>
          <Quiet label={k.afford.heading} accessibilityRole="link" onPress={() => router.push({ pathname: "/kalkyler", params: { del: "rad" } })} />
        </Part>
      </View>
    </View>
  );
}

/** The newest annual report that this reader may open and that the portal has been able to read. */
export const reportOf = (home: Home) => home.documents.filter((d) => d.report).sort((a, b) => b.report!.year - a.report!.year)[0];

const FIRST = 3;
/** The association's own figures, in plain words. The portal explains and never gives a grade. */
export function AssociationCheck({ home, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const { k, say, format, locale } = useWords();
  const t = k.association;
  const [all, setAll] = useState(false);
  const document = reportOf(home);
  if (!document) return null;
  const review = reviewAssociation(home, document.report!, today);
  const questions = boardQuestions(review, speech(locale));
  const { latest, report } = review;
  const guide = (key: string) => rateOn(key, today, rates).value;
  const [low, high, veryHigh] = ["debt-per-m2-low-max", "debt-per-m2-high-min", "debt-per-m2-very-high-min"].map(guide) as [number, number, number];
  const debt = latest.debtPerOwnedArea ?? latest.debtPerArea;
  const band = debt === undefined ? undefined : debt >= veryHigh ? t.band.veryHigh : debt >= high ? t.band.high : debt < low ? t.band.low : t.band.middle;
  const trend = review.feeTrend;
  const figure = (label: string, value: string, ...more: (string | false | undefined)[]) => (
    <View key={label} style={{ gap: 2 }}>
      <Body strong>{label}</Body>
      <Display size={36} level={3}>
        {value}
      </Display>
      <Body soft>{more.filter(Boolean).join(" ")}</Body>
    </View>
  );
  return (
    <Part title={t.title} size={30} gap={24}>
      <Body lead>{t.text(latest.year)}</Body>
      {debt !== undefined &&
        figure(
          latest.debtPerOwnedArea !== undefined ? t.debtOwned : t.debt,
          format.money(debt),
          `${band}.`,
          t.bandNote(format.money(low), format.money(high)),
          review.shareOfDebt !== undefined && t.shareOfDebt(format.money(Math.round(review.shareOfDebt / 1000) * 1000)),
          review.priceWithDebtPerArea !== undefined && t.withDebt(format.money(review.priceWithDebtPerArea)),
        )}
      {latest.feePerArea !== undefined && figure(t.fee, format.money(latest.feePerArea), trend && (Math.abs(trend.share) < 0.005 ? t.still(trend.from, trend.to) : t.trend(format.percent(Math.abs(trend.share)), trend.from, trend.to, trend.share > 0)))}
      {latest.interestSensitivity !== undefined && figure(t.sensitivity, format.percent(latest.interestSensitivity / 100, 1), `${t.sensitivityOf(format.percent(latest.interestSensitivity / 100, 1))}.`, review.feeRise !== undefined && t.sensitivityHere(format.money(review.feeRise)))}
      {latest.savingPerArea !== undefined && figure(t.saving, format.money(latest.savingPerArea), t.savingNote(format.money(guide("saving-per-m2-good-min")), format.money(guide("saving-per-m2-good-max"))))}
      <View style={{ gap: 16 }}>
        <Display size={26} level={3}>
          {t.ask}
        </Display>
        {(all ? questions : questions.slice(0, FIRST)).map((q) => (
          <View key={q.ask}>
            <Body strong>{q.ask}</Body>
            <Body soft>{q.why}</Body>
          </View>
        ))}
        {questions.length > FIRST + 1 && <Quiet label={all ? say.home.less : t.allQuestions(questions.length)} accessibilityState={{ expanded: all }} aria-expanded={all} onPress={() => setAll(!all)} />}
      </View>
      <View>
        <Body small soft>
          {[t.own, report.scanned && t.scanned].filter(Boolean).join(" ")}
        </Body>
        <Quiet label={t.from(report.page)} accessibilityRole="link" onPress={() => void Linking.openURL(`${document.url}#page=${report.page}`)} />
      </View>
    </Part>
  );
}
