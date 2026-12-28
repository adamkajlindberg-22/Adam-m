import { useState, type ReactNode } from "react";
import { Linking, View } from "react-native";
import { affordable, changeHome, costOfHome, OWN_PRICE as OWN, pageOf, saleOf, type Home, type LendingRules, type MonthlyCost, type RateSource, type SaleRules } from "@ljuset/domain";
import { Night, useTheme, useWords } from "@/settings";
import { gutter, measure } from "@/theme";
import { Body, Check, Choice, Display, Field, Press, Quiet, Row } from "@/ui";
import { useNumbers } from "./numbers";

export const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);
const digits = (s: string) => Number(s.replace(/\D/g, "").slice(0, 10));

/** A sum in kronor, written as people write it. */
export function Amount({ label, value, onChange, error, more, empty, note }: { label: string; value: number | undefined; onChange: (v: number) => void; error?: string; more?: string; empty?: boolean; note?: string }) {
  const { format } = useWords();
  const field = <Field label={label} more={more} error={error} inputMode="numeric" value={value || (value === 0 && !empty) ? format.number(value) : ""} onChangeText={(s) => onChange(digits(s))} />;
  if (!note) return field;
  return (
    <View style={{ gap: 6 }}>
      {field}
      <Body small soft>
        {note}
      </Body>
    </View>
  );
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

/** Every sum stands in the evening light, with the answer above what it is made of. */
function Sums({ title, answer, children }: { title: string; answer: ReactNode; children: ReactNode }) {
  return (
    <Night>
      <Frame>
        <Display size={30} level={3}>
          {title}
        </Display>
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          {answer}
        </View>
        {children}
      </Frame>
    </Night>
  );
}
/** Reads the light inside the night, which its parent cannot. */
function Frame({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.ground, paddingVertical: 32 }}>
      <View style={{ paddingHorizontal: gutter, gap: 20, width: "100%", maxWidth: measure + gutter * 2, alignSelf: "center" }}>{children}</View>
    </View>
  );
}
const Total = ({ children }: { children: string }) => (
  <Display size={56} level={3}>
    {children}
  </Display>
);

/** What the month is made of, as a line and as a list. */
function Parts({ cost }: { cost: MonthlyCost }) {
  const t = useTheme();
  const { say, format } = useWords();
  const c = say.home.calculator.parts;
  const parts = [
    [c.interest, cost.interest],
    [c.amortisation, cost.amortisation],
    [c.fee, cost.fee],
    [c.operating, cost.operating],
  ] as const;
  return (
    <>
      <View accessible={false} style={{ flexDirection: "row", height: 6, gap: 2, marginVertical: 8 }}>
        {parts.map(([label, v], i) => (v > 0 ? <View key={label} style={{ flexGrow: v, backgroundColor: [t.accent, t.ink, t.inkSoft, t.line][i] }} /> : null))}
      </View>
      {parts.map(([label, v]) =>
        v > 0 || label === c.amortisation ? (
          <Row key={label} label={label}>
            {format.money(v)}
          </Row>
        ) : null,
      )}
    </>
  );
}

function Interest({ rules, note }: { rules: LendingRules; note?: boolean }) {
  const { say, format, k, locale } = useWords();
  const { numbers: n, change } = useNumbers();
  const [text, setText] = useState<string>();
  const month = new Intl.DateTimeFormat(locale === "sv" ? "sv-SE" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(noon(`${rules.usual.month}-15`));
  return (
    <View style={{ gap: 6 }}>
      <Field
        label={say.home.calculator.interest}
        inputMode="decimal"
        value={text ?? new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: 2 }).format(n.interest ?? rules.usual.interest)}
        onChangeText={(s) => {
          const clean = s.replace(/[^\d,.]/g, "").slice(0, 5);
          setText(clean);
          const v = Number(clean.replace(",", "."));
          if (clean && v >= 0 && v <= 15) change({ interest: v });
        }}
        onBlur={() => setText(undefined)}
      />
      {note && (
        <Body small soft>
          {k.buy.usual(format.percent(rules.usual.interest / 100, 2), month)}
        </Body>
      )}
    </View>
  );
}
function Buyers() {
  const { k } = useWords();
  const { numbers: n, change } = useNumbers();
  return <Choice label={k.buy.buyers} value={n.buyers === 2 ? 2 : 1} onChange={(b) => change({ buyers: b })} options={([1, 2] as const).map((b) => ({ value: b, label: k.buy.buyer[b] }))} />;
}
/** What a home that is not Adam's costs beside the loan. */
function Running() {
  const { k } = useWords();
  const { numbers: n, change } = useNumbers();
  return (
    <>
      <Amount label={k.buy.fee} value={n.fee ?? 0} empty onChange={(fee) => change({ fee })} />
      <Amount label={k.buy.operating} value={n.operating ?? 0} empty onChange={(operating) => change({ operating })} />
    </>
  );
}

/** What a home costs in a month: one of Adam's, or any other. */
export function BuyCalculator({ home, rules, title }: { home?: Home; rules: LendingRules; title: string }) {
  const { say, format, k: words } = useWords();
  const c = say.home.calculator;
  const k = words.buy;
  const { numbers: n, change } = useNumbers();
  const { price, interest, down, cost } = costOfHome(home, n, rules);
  const at = (more: number) => [format.percent((interest + more) / 100, 2), format.money(costOfHome(home, { ...n, down, interest: interest + more }, rules).cost.total)] as const;
  return (
    <Sums
      title={title}
      answer={
        price === 0 ? (
          <Body lead>{c.empty}</Body>
        ) : (
          <>
            <Body soft>{c.result}</Body>
            <Total>{format.money(cost.total)}</Total>
            <Parts cost={cost} />
            <Body soft style={{ paddingTop: 12 }}>
              {[
                cost.relief >= 1 && (n.buyers === 2 ? k.relief : k.reliefOne)(format.money(cost.total - cost.relief)),
                `${c.loan(format.money(cost.loan), format.percent(cost.loanToValue))}.`,
                cost.amortisationRate ? c.amortisation(format.percent(cost.amortisationRate)) : k.free(format.percent(rules.amortisation.at(-1)!.above)),
                home ? home.operatingCost === undefined && k.noOperating : !n.fee && !n.operating && k.noFee,
              ]
                .filter(Boolean)
                .join(" ")}
            </Body>
            {cost.loan > 0 && <Body soft>{k.rise(...at(1), ...at(3))}</Body>}
            {!cost.withinLimit && <Body alert>{k.limit(format.percent(rules.maxLoanToValue), format.money(cost.minimumDownPayment))}</Body>}
          </>
        )
      }
    >
      <Amount label={c.price} value={price} empty more={home && !home.price ? c.ownPrice : undefined} onChange={(v) => change({ prices: { ...n.prices, [home?.id ?? OWN]: v } })} />
      <Amount label={c.down} value={down} empty={!price} onChange={(v) => change({ down: v })} />
      <Interest rules={rules} note />
      {!home && <Running />}
      <Buyers />
      <Sources
        sources={[
          [k.sources.rules, rules.source],
          [k.sources.relief, rules.reliefSource],
          [k.sources.rate, rules.usual.source],
        ]}
      >
        {k.basis(format.date(noon(rules.from ?? rules.source.checkedAt)), format.date(noon(rules.source.checkedAt)))}
      </Sources>
    </Sums>
  );
}

/** From what one has and wants to pay to the dearest home, and which of Adam's homes that reaches. */
export function AffordCalculator({ homes, rules, onOpen }: { homes: Home[]; rules: LendingRules; onOpen: (home: Home) => void }) {
  const t = useTheme();
  const { say, format, k } = useWords();
  const w = k.afford;
  const { numbers: n, change } = useNumbers();
  const [cash, month] = [n.down ?? 0, n.month ?? 0];
  const a = affordable({ cash, month, interestPercent: n.interest ?? rules.usual.interest, monthlyFee: n.fee, operatingCost: n.operating, buyers: n.buyers }, rules);
  const ready = cash > 0 && month > 0;
  const selling = homes.filter((h) => h.status !== "sold");
  const priced = selling.filter((h) => n.prices[h.id] ?? h.price).map((h) => ({ home: h, ...costOfHome(h, { ...n, down: cash }, rules) }));
  return (
    <View style={{ gap: 32 }}>
      <Sums
        title={w.heading}
        answer={
          !ready || a.price === 0 ? (
            <Body lead>{ready ? w.nothing : w.empty}</Body>
          ) : (
            <>
              <Body soft>{w.result}</Body>
              <Total>{format.money(a.price)}</Total>
              <Body>{a.byCash < a.byMonth ? w.cashStops(format.money(a.byMonth)) : w.monthStops(format.money(a.byCash))}</Body>
              <Parts cost={a.cost} />
              <Body soft style={{ paddingTop: 12 }}>
                {[`${say.home.calculator.loan(format.money(a.cost.loan), format.percent(a.cost.loanToValue))}.`, !n.fee && w.noFee].filter(Boolean).join(" ")}
              </Body>
            </>
          )
        }
      >
        <Amount label={w.cash} value={cash} empty onChange={(down) => change({ down })} />
        <Amount label={w.month} value={month} empty note={w.monthNote} onChange={(v) => change({ month: v })} />
        <Running />
        <Interest rules={rules} />
        <Buyers />
        <Sources
          sources={[
            [k.buy.sources.rules, rules.source],
            [k.buy.sources.rate, rules.usual.source],
          ]}
        >
          {`${w.basis} ${k.buy.basis(format.date(noon(rules.from ?? rules.source.checkedAt)), format.date(noon(rules.source.checkedAt)))}`}
        </Sources>
      </Sums>
      {ready && priced.length > 0 && (
        <View style={{ paddingHorizontal: gutter, width: "100%", maxWidth: measure + gutter * 2, alignSelf: "center" }}>
          <Display size={30} level={3} style={{ paddingBottom: 8 }}>
            {w.homes}
          </Display>
          {priced.map(({ home, price, cost }) => (
            <Press key={home.id} wide accessibilityRole="link" onPress={() => onOpen(home)} style={{ paddingVertical: 14, borderBottomWidth: 1, borderColor: t.line }}>
              <Body strong>{home.address}</Body>
              <Body>{`${format.money(price)}, ${format.perMonth(cost.total)}`}</Body>
              <Body soft>{!cost.withinLimit ? w.moreCash(format.money(cost.minimumDownPayment - cash)) : cost.total > month ? w.over(format.money(cost.total - month)) : w.fits}</Body>
            </Press>
          ))}
          {priced.length < selling.length && (
            <Body small soft style={{ paddingTop: 12 }}>
              {w.unpriced}
            </Body>
          )}
        </View>
      )}
    </View>
  );
}

/** What someone earns on their home is their own business, so it lives only as long as the page is open. */
export type Told = Record<"sold" | "costs" | "bought" | "improvements" | "contributions" | "loan" | "next", number> & { share: number };
export const TOLD: Told = { sold: 0, costs: 0, bought: 0, improvements: 0, contributions: 0, loan: 0, next: 0, share: 100 };
interface Telling {
  rules: SaleRules;
  told: Told;
  onTold: (next: Partial<Told>) => void;
}

/** What is left after a sale. */
export function SaleCalculator({ rules, told, onTold }: Telling) {
  const { format, k: words, w, a } = useWords();
  const k = words.sale;
  const sale = saleOf({ ...told, share: told.share / 100, ...(told.next ? {} : { next: undefined }) }, rules);
  const set = (key: keyof Told) => (v: number) => onTold({ [key]: v });
  return (
    <Sums
      title={k.heading}
      answer={
        !told.sold || !told.bought ? (
          <Body lead>{k.empty}</Body>
        ) : (
          <>
            <Body soft>{k.result}</Body>
            <Total>{format.money(sale.left)}</Total>
            <Row label={sale.gain < 0 ? k.loss : k.gain}>{format.money(Math.abs(sale.gain))}</Row>
            <Row label={sale.deferral ? k.taxLater : k.tax}>{format.money(sale.deferral?.taxNow ?? sale.tax)}</Row>
            {sale.deferral && <Body style={{ paddingTop: 12 }}>{k.waits(format.money(sale.deferral.gain))}</Body>}
            {sale.deductibleLoss > 0 && <Body style={{ paddingTop: 12 }}>{k.deductible(format.money(sale.deductibleLoss))}</Body>}
          </>
        )
      }
    >
      <Amount label={k.sold} value={told.sold} empty onChange={set("sold")} />
      <Amount label={k.bought} value={told.bought} empty onChange={set("bought")} />
      <Amount label={k.costs} value={told.costs} empty onChange={set("costs")} />
      <Amount label={k.improvements} value={told.improvements} empty note={k.improvementsNote(format.money(rules.leastImprovement))} onChange={set("improvements")} />
      <Amount label={w.book.contributions} value={told.contributions} empty onChange={set("contributions")} />
      <Amount label={k.loan} value={told.loan} empty onChange={set("loan")} />
      <Field label={k.share} inputMode="numeric" value={told.share ? String(told.share) : ""} onChangeText={(s) => onTold({ share: Math.min(100, digits(s)) })} />
      <Amount label={k.next} value={told.next} empty note={k.nextNote} onChange={set("next")} />
      <Sources
        sources={[
          [k.sources.tax, rules.source],
          [k.sources.deferral, rules.deferralSource],
        ]}
      >
        {`${a.sums.sale} ${k.basis(format.percent(rules.tax), format.date(noon(rules.source.checkedAt)))}`}
      </Sources>
    </Sums>
  );
}

/** Both sides of a move in one picture: what the sale leaves, and what the next home will cost in a month. */
export function ChangeCalculator({ homes, rules, told, onTold, lending }: Telling & { homes: Home[]; lending: LendingRules }) {
  const { say, format, k, a } = useWords();
  const w = k.change;
  const { numbers: n, change } = useNumbers();
  const [picked, setPicked] = useState(OWN);
  const [savings, setSavings] = useState(0);
  const [today, setToday] = useState(0);
  const [defer, setDefer] = useState(false);
  const home = homes.find((h) => h.id === picked);
  const price = n.prices[home?.id ?? OWN] ?? home?.price ?? 0;
  const c = changeHome(
    {
      sale: { ...told, share: told.share / 100 },
      price,
      savings,
      defer,
      interestPercent: n.interest ?? lending.usual.interest,
      monthlyFee: home ? home.monthlyFee : n.fee,
      extras: home?.mandatoryExtras.map((e) => e.monthly),
      operatingCost: home ? home.operatingCost : n.operating,
      buyers: n.buyers,
    },
    rules,
    lending,
  );
  const more = c.cost.total - today;
  const heading = (text: string) => (
    <Display size={24} level={3} style={{ paddingTop: 8 }}>
      {text}
    </Display>
  );
  return (
    <Sums
      title={w.heading}
      answer={
        !told.sold || !told.bought || !price ? (
          <Body lead>{w.empty}</Body>
        ) : (
          <>
            <Body soft>{w.result}</Body>
            <Total>{format.money(c.cost.total)}</Total>
            {today > 0 && <Body>{Math.abs(more) < 1 ? w.same : (more > 0 ? w.more : w.less)(format.money(Math.abs(more)))}</Body>}
            <Parts cost={c.cost} />
            <View style={{ height: 20 }} />
            <Row label={w.left}>{format.money(c.sale.left)}</Row>
            <Row label={defer && c.sale.deferral ? k.sale.taxLater : k.sale.tax}>{format.money(c.sale.deferral?.taxNow ?? c.sale.tax)}</Row>
            <Row label={say.home.calculator.down}>{format.money(c.down)}</Row>
            <Row label={w.loan}>{format.money(c.cost.loan)}</Row>
            <Row label={w.over}>{c.over >= 1 && format.money(c.over)}</Row>
            {defer && (
              <Body soft style={{ paddingTop: 12 }}>
                {c.sale.deferral ? k.sale.waits(format.money(c.sale.deferral.gain)) : w.noDeferral}
              </Body>
            )}
            {c.short >= 1 && <Body alert>{w.short(format.money(c.short), format.percent(lending.maxLoanToValue))}</Body>}
          </>
        )
      }
    >
      {heading(w.old)}
      <Amount label={k.sale.sold} value={told.sold} empty onChange={(sold) => onTold({ sold })} />
      <Amount label={k.sale.bought} value={told.bought} empty onChange={(bought) => onTold({ bought })} />
      <Amount label={k.sale.loan} value={told.loan} empty onChange={(loan) => onTold({ loan })} />
      <Amount label={k.sale.costs} value={told.costs} empty onChange={(costs) => onTold({ costs })} />
      <Amount label={k.sale.improvements} value={told.improvements} empty note={k.sale.improvementsNote(format.money(rules.leastImprovement))} onChange={(improvements) => onTold({ improvements })} />
      <Amount label={w.today} value={today} empty onChange={setToday} />
      {heading(w.next)}
      <Choice hidden label={k.buy.home} value={picked} onChange={setPicked} options={[{ value: OWN as string, label: w.other }, ...homes.filter((h) => h.status !== "sold").map((h) => ({ value: h.id, label: h.address }))]} />
      <Amount label={say.home.calculator.price} value={price} empty more={home && !home.price ? say.home.calculator.ownPrice : undefined} onChange={(v) => change({ prices: { ...n.prices, [home?.id ?? OWN]: v } })} />
      {!home && <Running />}
      <Amount label={w.savings} value={savings} empty onChange={setSavings} />
      <Interest rules={lending} />
      <Buyers />
      <Check label={w.defer} value={defer} onChange={setDefer} />
      <Sources
        sources={[
          [k.sale.sources.tax, rules.source],
          [k.sale.sources.deferral, rules.deferralSource],
          [k.buy.sources.rules, lending.source],
          [w.deed, lending.deed.source],
        ]}
      >
        {`${a.sums.sale} ${w.basis(format.percent(lending.deed.share, 1), format.date(noon(rules.source.checkedAt)))}`}
      </Sources>
    </Sums>
  );
}
