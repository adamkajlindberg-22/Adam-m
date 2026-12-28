import type { ReactNode } from "react";
import { View } from "react-native";
import type { Moment, SaleNumbers } from "@ljuset/domain";
import { Night, useTheme, useWords } from "@/settings";
import { pocket } from "@/state";
import { Body, Dark, Display, Part, Quiet } from "@/ui";
import { noon } from "./book-form";

/** Every number is a sentence, so that nobody has to guess what it counts. */
export function Interest({ numbers: n }: { numbers?: SaleNumbers }) {
  const { w: all, format } = useWords();
  const { sale: w, queue } = all;
  if (!n) return null;
  const counted: [number, string][] = [[n.buyers, w.buyers(n.buyers)], ...(n.views ? [[n.views.all, w.views(n.views.all, format.number(n.views.week))] as [number, string]] : []), [n.saved, w.saved(n.saved)], [n.questions, w.questions(n.questions)]];
  // A row of zeros says nothing. What there is to count is shown, and an empty queue is told in words.
  const lines = counted.filter(([count]) => count);
  return (
    <Night>
      <Dark>
        <Display size={40}>{w.interest}</Display>
        {lines.map(([count, text]) => (
          <View key={text} accessible accessibilityLabel={`${format.number(count)} ${text}`} style={{ flexDirection: "row", alignItems: "baseline", gap: 16 }}>
            <Display size={44} level={3} style={{ minWidth: 64 }}>
              {format.number(count)}
            </Display>
            <Body style={{ flex: 1 }}>{text}</Body>
          </View>
        ))}
        {!lines.length && <Body lead>{w.interestNone}</Body>}
        {!n.buyers && <Body>{queue.none}</Body>}
        <Body small soft>{`${w.interestText} ${queue.how}`}</Body>
      </Dark>
    </Night>
  );
}

/** What is ahead in the order it comes, and what has happened with the latest first. */
export function Timeline({ ahead, past }: { ahead: Moment[]; past: Moment[] }) {
  const { w: all } = useWords();
  const w = all.sale;
  const list = (title: string, moments: Moment[], none: string, next?: boolean) => (
    <View style={{ gap: 4 }}>
      <Display size={26} level={3}>
        {title}
      </Display>
      {moments.length ? moments.map((m, i) => <Line key={i} moment={m} ahead={next} />) : <Body soft>{none}</Body>}
    </View>
  );
  return (
    <Part title={w.timeline} gap={24}>
      {list(w.ahead, ahead, w.aheadNone, true)}
      {list(w.past, past, w.pastNone)}
      <Body small soft>
        {w.bids}
      </Body>
    </Part>
  );
}

function Line({ moment: m, ahead }: { moment: Moment; ahead?: boolean }) {
  const theme = useTheme();
  const { t, w: all, format } = useWords();
  const w = all.sale;
  const row = (title: string, more?: ReactNode) => (
    <View style={{ gap: 2, paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.line }}>
      {m.at && (
        <Body small soft>
          {format.dayOfYear(m.at.length === 10 ? noon(m.at) : new Date(m.at))}
        </Body>
      )}
      <Body>{title}</Body>
      {more}
    </View>
  );
  const soft = (text: string) => (
    <Body small soft>
      {text}
    </Body>
  );
  switch (m.kind) {
    case "step":
      return row(
        m.step.what,
        <>
          {soft(m.step.who === "seller" ? w.yours : w.adams)}
          {!ahead && m.step.who === "seller" && <Quiet label={w.undo} more={m.step.what} onPress={() => pocket.do({ do: "step", id: m.step.id, done: false })} />}
        </>,
      );
    case "viewing": {
      const n = m.numbers;
      if (ahead) return row(`${w.viewing}, ${format.time(new Date(m.at))}`, n && n.signed > 0 && soft(w.signed(n.signed)));
      const said = n ? (["yes", "maybe", "no"] as const).flatMap((k) => (n[k] ? [w.said[k](n[k])] : [])) : [];
      return row(w.viewing, n && soft([w.signed(n.signed), w.came(n.came), ...said].join(", ")));
    }
    case "pictures":
    case "text":
      return row(w.moments[m.kind][m.answer.says]);
    case "consent":
      return row(w.moments.consent[m.consent.says]);
    case "preview":
      return row(w.moments.preview);
    case "update":
      return row(
        w.adamSays,
        <View style={{ gap: 4, marginTop: 4, paddingLeft: 16, borderLeftWidth: 1, borderColor: theme.accent }}>
          <Body lead>{m.update.text}</Body>
          {m.update.day && soft(`${t.room.about}: ${w.viewing.toLowerCase()} ${format.dayOfYear(noon(m.update.day))}`)}
        </View>,
      );
  }
}
