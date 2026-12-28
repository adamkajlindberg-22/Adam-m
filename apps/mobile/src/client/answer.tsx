import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import type { Cite, Next, Part as Piece } from "@ljuset/concierge";
import { AREA_NAMES, type Answered, type Home } from "@ljuset/domain";
import { gateway } from "@/gateway";
import { Labelled, Photo } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { type } from "@/theme";
import { Area, Body, Display, Icon, Press, Quiet, Row } from "@/ui";

const toHome = (slug: string) => router.push({ pathname: "/bostader/[slug]", params: { slug } });
interface Props {
  question: string;
  answer: Answered;
  homes: Home[];
  onAsk: (question: string) => void;
  onAdam: () => void;
  sent: boolean;
}

/** The question, the answer, and where each thing in it stands. */
export function AnswerBlock({ question, answer, homes, onAsk, onAdam, sent }: Props) {
  const { k } = useWords();
  const theme = useTheme();
  const sources = answer.sources as Cite[][];
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 16, paddingBottom: 32, borderBottomWidth: 1, borderColor: theme.line }}>
      <Display size={28}>{question}</Display>
      <Paragraphs text={answer.text} />
      {(answer.parts as Piece[]).map((p, i) => (
        <PieceBlock key={i} piece={p} homes={homes} onAsk={onAsk} />
      ))}
      <Body small soft>
        {answer.by === "ai" ? k.ask.by.ai : k.ask.by.sources}
      </Body>
      {sources.length > 0 && (
        <View style={{ gap: 8 }}>
          <Press accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Body strong>{`${k.source.title} (${sources.length})`}</Body>
            <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
              <Icon name="down" />
            </View>
          </Press>
          {/* The first is always in sight: an answer without its source is only a claim. */}
          {(open ? sources : sources.slice(0, 1)).map((group, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 12 }}>
              <Body small soft>
                {i + 1}
              </Body>
              <View style={{ flex: 1, gap: 4 }}>
                {group.map((c, j) => (
                  <SourceLine key={j} cite={c} homes={homes} />
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
      <NextStep next={answer.next as Next | undefined} homes={homes} onAdam={onAdam} sent={sent} />
    </View>
  );
}

/** The words as they are written, with the small numbers that lead to the sources. */
export function Paragraphs({ text }: { text: string }) {
  const theme = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {text.split(/\n{2,}/).map((p, i) => (
        <Body key={i} lead={i === 0} select>
          {p.split(/(\s*\[\d+\])/).map((bit, j): ReactNode => {
            const n = /^\s*\[(\d+)\]$/.exec(bit)?.[1];
            return n ? (
              <Text key={j} style={{ fontSize: 13, fontFamily: type.strong, color: theme.inkSoft }}>
                {"\u00a0"}
                {n}
              </Text>
            ) : (
              bit
            );
          })}
        </Body>
      ))}
    </View>
  );
}

function SourceLine({ cite: c, homes }: { cite: Cite; homes: Home[] }) {
  const { format, k } = useWords();
  const t = k.source;
  const home = homes.find((h) => h.id === c.listingId);
  const day = c.date && format.date(new Date(c.date.length === 10 ? `${c.date}T12:00:00Z` : c.date));
  const about = [c.publisher !== c.title && c.publisher, c.page && t.page(c.page), c.scanned && t.scanned, day && (c.kind === "document" ? t.dated(day) : c.kind === "home" ? t.fetched(day) : t.checked(day))].filter(Boolean).join(", ");
  const go = c.kind === "home" && home ? () => toHome(home.slug) : c.url ? () => void Linking.openURL(c.url!.startsWith("/") ? gateway.page(c.url!) : c.kind === "document" && c.page ? `${c.url}#page=${c.page}` : c.url!) : undefined;
  return (
    <Pressable accessibilityRole={go ? "link" : undefined} disabled={!go} onPress={go} hitSlop={6}>
      <Body small style={go ? { textDecorationLine: "underline" } : undefined}>
        {c.title}
      </Body>
      {about ? (
        <Body small soft>
          {about}
        </Body>
      ) : null}
    </Pressable>
  );
}

function PieceBlock({ piece: p, homes, onAsk }: { piece: Piece; homes: Home[]; onAsk: (question: string) => void }) {
  const theme = useTheme();
  const { say, format, k } = useWords();
  const homeOf = (slug?: string) => homes.find((h) => h.slug === slug);
  const box = { padding: 16, borderWidth: 1, borderColor: theme.line } as const;
  switch (p.kind) {
    case "cost": {
      const t = say.home.calculator.parts;
      return (
        <View style={box}>
          <Body small soft>
            {k.ask.perMonth}
          </Body>
          <Display size={36} level={3}>
            {format.money(p.total)}
          </Display>
          {([[t.interest, p.parts.interest], [t.amortisation, p.parts.amortisation], [t.fee, p.parts.fee], [t.operating, p.parts.operating]] as const).map(([label, v]) => (
            <Row key={label} label={label}>
              {v > 0 && format.money(v)}
            </Row>
          ))}
        </View>
      );
    }
    case "association": {
      const t = k.association;
      const f = p.figures;
      return (
        <View style={box}>
          <Body strong>{`${t.title}, ${p.year}`}</Body>
          <Row label={t.debt}>{f.debtPerArea && format.money(f.debtPerArea)}</Row>
          <Row label={t.fee}>{f.feePerArea && format.money(f.feePerArea)}</Row>
          <Row label={t.saving}>{f.savingPerArea !== undefined && format.money(f.savingPerArea)}</Row>
          <Row label={t.sensitivity}>{f.interestSensitivity && format.percent(f.interestSensitivity / 100, 1)}</Row>
        </View>
      );
    }
    case "near":
      return (
        <View style={box}>
          {p.places.map((x) => (
            <Row key={`${x.of}${x.name}`} label={x.name}>
              {x.km < 0.95 ? `${Math.max(50, Math.round(x.km * 20) * 50)}\u00a0m` : `${format.decimal(x.km)}\u00a0km`}
            </Row>
          ))}
        </View>
      );
    case "picture": {
      const home = homeOf(p.slug);
      return (
        <View style={{ gap: 4 }}>
          <Labelled picture={p.picture} width={960} />
          {home ? <Quiet label={home.address} onPress={() => toHome(home.slug)} /> : <Body small soft>{k.ask.picture}</Body>}
        </View>
      );
    }
    case "homes":
      return (
        <View style={{ gap: 12 }}>
          {p.slugs.flatMap((slug) => {
            const h = homeOf(slug);
            if (!h) return [];
            return [
              <Press key={slug} wide accessibilityRole="link" accessibilityLabel={[h.address, h.price && format.money(h.price)].filter(Boolean).join(", ")} onPress={() => toHome(slug)} style={{ flexDirection: "row", gap: 14, alignItems: "center" }}>
                <Photo picture={h.hero} width={320} focus={h.heroFocus} decorative style={{ width: 80, aspectRatio: 1 }} />
                <View style={{ flex: 1 }}>
                  <Body strong>{h.address}</Body>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12 }}>
                    {!!h.roomCount && <Body soft>{say.facts.roomCount(format.decimal(h.roomCount))}</Body>}
                    {!!h.livingArea && <Area soft value={h.livingArea} />}
                    {!!h.price && <Body soft>{format.money(h.price)}</Body>}
                  </View>
                </View>
              </Press>,
            ];
          })}
        </View>
      );
    case "topics":
      return <Suggestions questions={p.questions} onAsk={onAsk} />;
  }
}

export function Suggestions({ questions, onAsk }: { questions: string[]; onAsk?: (question: string) => void }) {
  const theme = useTheme();
  return (
    <View>
      {questions.map((q) => (
        <Press key={q} wide disabled={!onAsk} accessibilityRole={onAsk ? "button" : "text"} onPress={() => onAsk?.(q)} style={{ minHeight: 52, justifyContent: "center", paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.line, ...(onAsk ? {} : { opacity: 1 }) }}>
          <Body>{q}</Body>
        </Press>
      ))}
    </View>
  );
}

/** What to do now. The portal picks it, never the AI. What only the web has opens there. */
function NextStep({ next, homes, onAdam, sent }: { next?: Next; homes: Home[]; onAdam: () => void; sent: boolean }) {
  const { k, locale } = useWords();
  const t = k.ask.next;
  if (sent) return <Body live>{k.ask.sentQuestion}</Body>;
  const web = (path: string) => () => void Linking.openURL(gateway.page(`${locale === "en" ? "/en" : ""}${path}`));
  const homeOf = (slug: string) => homes.find((h) => h.slug === slug);
  const step = (): [string, () => void] | undefined => {
    switch (next?.do) {
      case "calculator":
        return next.slug && homeOf(next.slug) ? [t.calculator, () => router.push({ pathname: "/bostader/[slug]", params: { slug: next.slug!, del: "money" } })] : [t.calculator, () => router.push("/kalkyler")];
      case "sale":
        return [t.sale, () => router.push({ pathname: "/kalkyler", params: { del: "salja" } })];
      case "home": {
        const home = homeOf(next.slug);
        return home && [next.section ? t[next.section] : t.home(home.address), () => router.push({ pathname: "/bostader/[slug]", params: { slug: next.slug, ...(next.section ? { del: next.section } : {}) } })];
      }
      case "area":
        return [t.area(AREA_NAMES[next.area]), web(`/omraden/${next.area}`)];
      case "compare":
      case "homes":
        return [t.homes, () => router.navigate("/")];
      default:
        return undefined;
    }
  };
  const first = step();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
      {first && <Quiet label={first[0]} onPress={first[1]} />}
      <Quiet label={t.adam} onPress={onAdam} />
    </View>
  );
}
