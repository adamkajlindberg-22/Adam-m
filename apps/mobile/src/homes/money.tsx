import { useState } from "react";
import { Linking, View } from "react-native";
import { costOfHome, lendingRulesOn, pageOf, rateOn, reviewAssociation, type Home, type Rate, type RateSource } from "@ljuset/domain";
import { boardQuestions, speech } from "@ljuset/concierge/words";
import { Night, useTheme, useWords } from "@/settings";
import { gutter, measure } from "@/theme";
import { Body, Choice, Display, Field, Part, Quiet, Row } from "@/ui";
import { useNumbers } from "./numbers";

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);

export function Money({ home: h, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const { say, format } = useWords();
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
      <Night>
        <Calculator home={h} today={today} rates={rates} />
      </Night>
    </View>
  );
}

const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 10));
/** A sum in kronor, written as people write it. */
export function Amount({ label, value, onChange, error, more, empty }: { label: string; value: number | undefined; onChange: (v: number) => void; error?: string; more?: string; empty?: boolean }) {
  const { format } = useWords();
  return <Field label={label} more={more} error={error} inputMode="numeric" value={value || (value === 0 && !empty) ? format.number(value) : ""} onChangeText={(s) => onChange(digits(s))} />;
}
export const Sources = ({ children, sources }: { children: string; sources: [string, RateSource][] }) => (
  <View>
    <Body small soft>
      {children}
    </Body>
    {sources.map(([label, s]) => (
      <Quiet key={label} label={`${label}: ${s.publisher}`} accessibilityRole="link" onPress={() => void Linking.openURL(pageOf(s))} />
    ))}
  </View>
);

function Calculator({ home, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const t = useTheme();
  const { say, format, k: words, locale } = useWords();
  const c = say.home.calculator;
  const k = words.buy;
  const { numbers: n, change } = useNumbers();
  const [interestText, setInterestText] = useState<string>();
  const rules = lendingRulesOn(today, rates);
  const { price, interest, down, cost } = costOfHome(home, n, rules);
  const buyers = n.buyers === 2 ? 2 : 1;
  const month = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(noon(`${rules.usual.month}-15`));
  const parts = [
    [c.parts.interest, cost.interest],
    [c.parts.amortisation, cost.amortisation],
    [c.parts.fee, cost.fee],
    [c.parts.operating, cost.operating],
  ] as const;
  return (
    <View style={{ backgroundColor: t.ground, paddingVertical: 32 }}>
      <View style={{ paddingHorizontal: gutter, gap: 20, width: "100%", maxWidth: measure + gutter * 2, alignSelf: "center" }}>
        <Display size={30} level={3}>
          {c.title}
        </Display>
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {price === 0 ? (
            <Body lead>{c.empty}</Body>
          ) : (
            <>
              <Body soft>{c.result}</Body>
              <Display size={56} level={3}>
                {format.money(cost.total)}
              </Display>
              <View accessible={false} style={{ flexDirection: "row", height: 6, gap: 2, marginVertical: 8 }}>
                {parts.map(([label, v], i) => (v > 0 ? <View key={label} style={{ flexGrow: v, backgroundColor: [t.accent, t.ink, t.inkSoft, t.line][i] }} /> : null))}
              </View>
              {parts.map(([label, v]) => (v > 0 || label === c.parts.amortisation ? <Row key={label} label={label}>{format.money(v)}</Row> : null))}
              <Body soft style={{ paddingTop: 12 }}>
                {[
                  cost.relief >= 1 && (buyers === 2 ? k.relief : k.reliefOne)(format.money(cost.total - cost.relief)),
                  `${c.loan(format.money(cost.loan), format.percent(cost.loanToValue))}.`,
                  cost.amortisationRate ? c.amortisation(format.percent(cost.amortisationRate)) : k.free(format.percent(rules.amortisation.at(-1)!.above)),
                  home.operatingCost === undefined && k.noOperating,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </Body>
              {!cost.withinLimit && <Body alert>{k.limit(format.percent(rules.maxLoanToValue), format.money(cost.minimumDownPayment))}</Body>}
            </>
          )}
        </View>
        <Amount label={c.price} value={price} empty more={home.price ? undefined : c.ownPrice} onChange={(v) => change({ prices: { ...n.prices, [home.id]: v } })} />
        <Amount label={c.down} value={down} empty={!price} onChange={(v) => change({ down: v })} />
        <Field
          label={c.interest}
          inputMode="decimal"
          value={interestText ?? format.decimal(interest)}
          onChangeText={(s) => {
            const clean = s.replace(/[^\d,.]/g, "").slice(0, 5);
            setInterestText(clean);
            const v = Number(clean.replace(",", "."));
            if (clean && v >= 0 && v <= 15) change({ interest: v });
          }}
          onBlur={() => setInterestText(undefined)}
        />
        <Body small soft>
          {k.usual(format.percent(rules.usual.interest / 100, 2), month)}
        </Body>
        <Choice label={k.buyers} value={buyers} onChange={(b) => change({ buyers: b })} options={([1, 2] as const).map((b) => ({ value: b, label: k.buyer[b] }))} />
        <Sources
          sources={[
            [k.sources.rules, rules.source],
            [k.sources.relief, rules.reliefSource],
            [k.sources.rate, rules.usual.source],
          ]}
        >
          {k.basis(format.date(noon(rules.from ?? rules.source.checkedAt)), format.date(noon(rules.source.checkedAt)))}
        </Sources>
      </View>
    </View>
  );
}

/** The newest annual report that this reader may open and that the portal has been able to read. */
export const reportOf = (home: Home) => home.documents.filter((d) => d.report).sort((a, b) => b.report!.year - a.report!.year)[0];

/** The association's own figures, in plain words. The portal explains and never gives a grade. */
export function AssociationCheck({ home, today, rates }: { home: Home; today: string; rates?: Rate[] }) {
  const { k, format, locale } = useWords();
  const t = k.association;
  const document = reportOf(home);
  if (!document) return null;
  const review = reviewAssociation(home, document.report!, today);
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
        {boardQuestions(review, speech(locale)).map((q) => (
          <View key={q.ask}>
            <Body strong>{q.ask}</Body>
            <Body soft>{q.why}</Body>
          </View>
        ))}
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
