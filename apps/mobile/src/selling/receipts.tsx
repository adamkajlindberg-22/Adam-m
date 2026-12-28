import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Linking, View } from "react-native";
import { improvementsOf, newId, pageOf, RECEIPT_KINDS, type Book, type BookEvent, type Receipt, type ReceiptKind, type SaleRules } from "@ljuset/domain";
import { DateField } from "@/components/date-field";
import { gateway } from "@/gateway";
import type { Attached } from "@/offline/queue";
import { photograph, pickPdf, pickPhotos, type Taken } from "@/phone/camera";
import { handOver, openFile, openMine } from "@/phone/files";
import { useTheme, useWords } from "@/settings";
import { pocket, useTry } from "@/state";
import { Action, Body, Check, Choice, Display, Field, Part, Quiet, Second } from "@/ui";
import { amountOf, Form, noon, today } from "./book-form";

/** What the home has cost, by year, and what of it can be used in the tax return one day. */
export function Receipts({ book, receipts, events, rules }: { book: Book; receipts: Receipt[]; events: BookEvent[]; rules: SaleRules }) {
  const theme = useTheme();
  const { w, format, locale } = useWords();
  const b = w.book;
  const [open, setOpen] = useState<string>();
  const file = useTry();
  const year = Number(today().slice(0, 4));
  const { years, total } = improvementsOf(receipts, year, rules.leastImprovement);
  const ordered = [...receipts].sort((x, y) => y.on.localeCompare(x.on));
  const list = () => {
    const cell = (v: string) => `"${v.replaceAll('"', '""')}"`;
    const rows = [b.listHead, ...ordered.map((r) => [r.on, r.what, b.kinds[r.kind].name, String(r.amount).replace(".", locale === "sv" ? "," : ".")])];
    // The first letter tells Excel that å, ä and ö are what they are.
    return handOver(`${book.address.replace(/[^\p{L}\d ]/gu, "")}.csv`, `\ufeff${rows.map((r) => r.map(cell).join(";")).join("\r\n")}`, "text/csv");
  };
  const show = (r: Receipt) =>
    file.run(async () => {
      const own = pocket.ownFile(r.file!.file);
      if (own) return openMine(typeof own === "string" ? own : own.uri);
      const { uri, headers = {} } = gateway.file(r.file!.file);
      await openFile(uri, `${r.id}.${r.file!.type === "application/pdf" ? "pdf" : "webp"}`, headers);
    });
  return (
    <Part title={b.receipts} gap={20}>
      {open === "new" ? <ReceiptForm book={book} events={events} onDone={() => setOpen(undefined)} /> : <Action icon="camera" label={b.addReceipt} onPress={() => setOpen("new")} />}
      {!receipts.length && open !== "new" && <Body lead>{b.receiptsNone}</Body>}
      {years.map((y) => (
        <View key={y.year} style={{ gap: 4 }}>
          <Display size={26} level={3}>
            {b.year(y.year, format.money(y.counted + y.outside))}
          </Display>
          <Body soft>{[y.counted > 0 && (y.enough ? b.enough : b.notEnough(format.money(rules.leastImprovement - y.counted))), y.outside > 0 && b.outside(format.money(y.outside))].filter(Boolean).join(". ")}</Body>
          {ordered
            .filter((r) => Number(r.on.slice(0, 4)) === y.year)
            .map((r) =>
              open === r.id ? (
                <ReceiptForm key={r.id} book={book} events={events} receipt={r} onDone={() => setOpen(undefined)} />
              ) : (
                <View key={r.id} style={{ paddingVertical: 12, borderBottomWidth: 1, borderColor: theme.line }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 16 }}>
                    <Body strong style={{ flex: 1 }}>
                      {r.what}
                    </Body>
                    <Body>{format.money(r.amount)}</Body>
                  </View>
                  <Body soft>{`${format.dayOfYear(noon(r.on))}. ${b.kinds[r.kind].name}`}</Body>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 24 }}>
                    {r.file && <Quiet icon="file" label={b.openFile} more={r.what} onPress={() => void show(r)} />}
                    <Quiet label={b.change} more={r.what} onPress={() => setOpen(r.id)} />
                  </View>
                </View>
              ),
            )}
        </View>
      ))}
      {file.error && <Body alert>{b.fileFailed}</Body>}
      {receipts.length > 0 && (
        <View style={{ gap: 12, padding: 20, backgroundColor: theme.raised }}>
          <Display size={28} level={3}>
            {b.sum(year)}
          </Display>
          <Body lead>{total ? b.sumText(format.money(total)) : b.sumNone}</Body>
          <Body small soft>
            {b.rule(format.money(rules.leastImprovement))}
          </Body>
          <Quiet label={`${rules.source.publisher}, ${b.source(format.date(noon(rules.source.checkedAt)))}`} accessibilityRole="link" onPress={() => void Linking.openURL(pageOf(rules.source))} />
          <Second icon="share" label={b.list} onPress={() => void list().catch(() => {})} />
        </View>
      )}
    </Part>
  );
}

function ReceiptForm({ book, events, receipt, onDone }: { book: Book; events: BookEvent[]; receipt?: Receipt; onDone: () => void }) {
  const { w, a } = useWords();
  const b = w.book;
  const [told, setTold] = useState({ what: receipt?.what ?? "", amount: receipt ? String(receipt.amount).replace(".", ",") : "", on: receipt?.on ?? today(), kind: receipt?.kind ?? ("repair" as ReceiptKind), event: receipt?.eventId ?? "", file: receipt?.file });
  const [taken, setTaken] = useState<Attached>();
  const [wrong, setWrong] = useState<{ what?: string; amount?: string; on?: string }>({});
  const [denied, setDenied] = useState(false);
  const read = useTry();
  const change = (next: Partial<typeof told>) => (setTold((x) => ({ ...x, ...next })), setWrong({}));
  const photo = (take: () => Promise<Taken[] | "denied">) =>
    read.run(async () => {
      setDenied(false);
      const got = await take();
      if (got === "denied") return setDenied(true);
      const one = got[0];
      if (!one) return;
      setTaken(one.file);
      // The portal makes every photograph into one kind, whatever the camera calls it.
      change({ file: { ...one.picture, type: "image/webp" } });
    });
  const pdf = () =>
    read.run(async () => {
      const one = await pickPdf();
      if (!one) return;
      setTaken(one);
      change({ file: { file: one.name, type: "application/pdf" } });
    });
  function save() {
    const amount = Math.round(amountOf(told.amount) * 100) / 100;
    const bad = { ...(told.what.trim() ? {} : { what: b.wrong.what }), ...(amount > 0 ? {} : { amount: b.wrong.amount }), ...(told.on ? {} : { on: b.wrong.on }) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    pocket.do({ do: "receipt", receipt: { id: receipt?.id ?? newId(), bookId: book.id, what: told.what.trim(), amount, on: told.on, kind: told.kind, ...(told.event ? { eventId: told.event } : {}), ...(told.file ? { file: told.file } : {}) } }, taken ? [taken] : []);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onDone();
  }
  return (
    <Form
      onSave={save}
      onCancel={onDone}
      busy={read.busy}
      onRemove={
        receipt &&
        (() => {
          pocket.do({ do: "drop-receipt", id: receipt.id });
          onDone();
        })
      }
    >
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
          <Second icon="camera" label={a.receipt.camera} disabled={read.busy} onPress={() => void photo(() => photograph("receipt"))} />
          <Quiet icon="pictures" label={a.receipt.library} onPress={() => void photo(() => pickPhotos("receipt", false))} />
          <Quiet icon="file" label={a.receipt.file} onPress={() => void pdf()} />
        </View>
        <Body small soft live>
          {read.busy ? b.reading : told.file ? b.fileReady : ""}
        </Body>
        {denied && <Body alert>{a.pass.denied}</Body>}
        {read.error && <Body alert>{b.fileFailed}</Body>}
      </View>
      <Field label={b.what} value={told.what} maxLength={200} error={wrong.what} onChangeText={(what) => change({ what })} />
      <Field label={b.amount} inputMode="decimal" value={told.amount} maxLength={14} error={wrong.amount} onChangeText={(amount) => change({ amount })} />
      <DateField label={b.on} value={told.on} error={wrong.on} onChange={(on) => change({ on })} />
      <View accessibilityRole="radiogroup" accessibilityLabel={b.kind}>
        <Body strong small>
          {b.kind}
        </Body>
        {RECEIPT_KINDS.map((k) => (
          <Check key={k} one label={b.kinds[k].name} note={b.kinds[k].text} value={told.kind === k} onChange={() => change({ kind: k })} />
        ))}
      </View>
      {events.length > 0 && <Choice label={b.belongs} value={told.event} onChange={(event) => change({ event })} options={[{ value: "", label: b.belongsNone }, ...events.map((e) => ({ value: e.id, label: e.what }))]} />}
    </Form>
  );
}
