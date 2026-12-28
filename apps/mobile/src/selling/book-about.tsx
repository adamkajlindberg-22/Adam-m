import { useState } from "react";
import { View } from "react-native";
import { AREA_KEYS, newId, type AreaKey, type Book } from "@ljuset/domain";
import { DateField } from "@/components/date-field";
import { Night, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Action, Body, Check, Choice, Dark, Display, Field, Part, Quiet, Second, Sure } from "@/ui";
import { amountOf, Form } from "./book-form";

export function BookForm({ book, onDone, onCancel }: { book?: Book; onDone: (id?: string) => void; onCancel?: () => void }) {
  const { w, say } = useWords();
  const b = w.book;
  const [told, setTold] = useState({ address: book?.address ?? "", area: (book?.area ?? "") as AreaKey | "", rooms: String(book?.rooms ?? ""), livingArea: String(book?.livingArea ?? ""), builtYear: String(book?.builtYear ?? "") });
  const [wrong, setWrong] = useState(false);
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong(false));
  function save() {
    if (!told.address.trim()) return setWrong(true);
    const { id = newId(), money } = book ?? {};
    const number = (key: "rooms" | "livingArea" | "builtYear", least: number, most: number) => {
      const n = amountOf(told[key]);
      return n >= least && n <= most ? { [key]: n } : {};
    };
    pocket.do({ do: "book", book: { id, address: told.address.trim(), ...(told.area ? { area: told.area } : {}), ...number("rooms", 1, 30), ...number("livingArea", 1, 2000), ...number("builtYear", 1500, 2100), ...(money ? { money } : {}) } });
    onDone(id);
  }
  return (
    <Form onSave={save} onCancel={onCancel}>
      <Field label={b.address} value={told.address} maxLength={160} autoComplete="street-address" error={wrong ? b.wrong.address : undefined} onChangeText={(address) => change({ address })} />
      <Choice label={b.area} value={told.area} onChange={(area) => change({ area })} options={[...AREA_KEYS.map((k) => ({ value: k as AreaKey | "", label: say.agentPage.areaNames[k] })), { value: "" as const, label: b.areaOther }]} />
      <Field label={b.rooms} inputMode="decimal" maxLength={4} value={told.rooms} onChangeText={(rooms) => change({ rooms })} />
      <Field label={b.livingArea} inputMode="decimal" maxLength={6} value={told.livingArea} onChangeText={(livingArea) => change({ livingArea })} />
      <Field label={b.builtYear} inputMode="numeric" maxLength={4} value={told.builtYear} onChangeText={(builtYear) => change({ builtYear })} />
    </Form>
  );
}

export function Sell({ book }: { book: Book }) {
  const { w } = useWords();
  const b = w.book;
  const { circle } = useMe();
  const sent = circle.questions.some((q) => q.kind === "valuation" && !q.answeredAt && q.text.includes(book.address));
  return (
    <Night>
      <Dark>
        <Display size={40}>{b.sell}</Display>
        <Body lead live>
          {sent ? b.sellSent : b.sellText}
        </Body>
        {!sent && <Action label={b.sellGo} onPress={() => pocket.do({ do: "ask", id: newId(), kind: "valuation", text: b.sellAsk(book.address) })} />}
      </Dark>
    </Night>
  );
}

const SUMS = ["bought", "contributions", "loan"] as const;
export function BookSettings({ book, onAnother }: { book: Book; onAnother?: () => void }) {
  const { w, format } = useWords();
  const b = w.book;
  const [open, setOpen] = useState<"about" | "money" | "drop">();
  const { money: m = {} } = book;
  const text = (n?: number) => (n ? format.number(n) : "");
  const [told, setTold] = useState({ bought: text(m.bought), boughtOn: m.boughtOn ?? "", contributions: text(m.contributions), loan: text(m.loan) });
  function saveMoney() {
    const { personId: _p, createdAt: _c, sharedAt: _s, money: _m, ...rest } = book;
    const sums = Object.fromEntries(SUMS.flatMap((k) => (amountOf(told[k]) ? [[k, Math.min(1e9, amountOf(told[k]))]] : [])));
    const money = { ...sums, ...(told.boughtOn ? { boughtOn: told.boughtOn } : {}) };
    pocket.do({ do: "book", book: { ...rest, ...(Object.keys(money).length ? { money } : {}) } });
    setOpen(undefined);
  }
  return (
    <Part title={b.settings} gap={12}>
      {open === "about" ? <BookForm book={book} onDone={() => setOpen(undefined)} onCancel={() => setOpen(undefined)} /> : <Quiet label={b.edit} onPress={() => setOpen("about")} />}
      {open === "money" ? (
        <Form onSave={saveMoney} onCancel={() => setOpen(undefined)}>
          <Display size={26} level={3}>
            {b.money}
          </Display>
          <Body soft>{b.moneyText}</Body>
          {SUMS.map((k) => (
            <Field key={k} label={b[k]} inputMode="numeric" maxLength={14} value={told[k]} onChangeText={(v) => setTold({ ...told, [k]: v })} />
          ))}
          <DateField label={b.boughtOn} value={told.boughtOn} onChange={(boughtOn) => setTold({ ...told, boughtOn })} />
        </Form>
      ) : (
        <Quiet label={b.money} onPress={() => setOpen("money")} />
      )}
      <Check label={b.share} note={[b.shareText, book.sharedAt && `${b.shared(format.date(new Date(book.sharedAt)))}.`].filter(Boolean).join(" ")} value={!!book.sharedAt} onChange={(yes) => pocket.do({ do: "share-book", id: book.id, yes })} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
        {onAnother && <Second label={b.another} onPress={onAnother} />}
        {open !== "drop" && <Quiet label={b.drop} onPress={() => setOpen("drop")} />}
      </View>
      {open === "drop" && <Sure text={b.dropSure(book.address)} yes={b.dropYes} no={b.dropNo} onNo={() => setOpen(undefined)} onYes={() => pocket.do({ do: "drop-book", id: book.id })} />}
    </Part>
  );
}
