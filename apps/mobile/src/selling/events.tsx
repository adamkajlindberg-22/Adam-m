import { Image } from "expo-image";
import { useState } from "react";
import { View } from "react-native";
import { newId, type Book, type BookEvent, type OwnPicture, type Receipt } from "@ljuset/domain";
import { DateField } from "@/components/date-field";
import type { Attached } from "@/offline/queue";
import { photograph, pickPhotos, type Taken } from "@/phone/camera";
import { ownSource } from "@/pictures";
import { useTheme, useWords } from "@/settings";
import { pocket, useTry } from "@/state";
import { Body, Display, Field, Part, Quiet, Second } from "@/ui";
import { Form, noon, today } from "./book-form";

/** What has been done to the home, before and after. */
export function Events({ book, events, receipts }: { book: Book; events: BookEvent[]; receipts: Receipt[] }) {
  const theme = useTheme();
  const { w, format } = useWords();
  const b = w.book;
  const [open, setOpen] = useState<string>();
  return (
    <Part title={b.events} gap={20}>
      {open === "new" ? <EventForm book={book} onDone={() => setOpen(undefined)} /> : <Second label={b.addEvent} onPress={() => setOpen("new")} />}
      {!events.length && open !== "new" && <Body soft>{b.eventsNone}</Body>}
      {[...events]
        .sort((x, y) => y.on.localeCompare(x.on))
        .map((e) => {
          if (open === e.id) return <EventForm key={e.id} book={book} event={e} onDone={() => setOpen(undefined)} />;
          const paid = receipts.filter((r) => r.eventId === e.id);
          return (
            <View key={e.id} style={{ gap: 6, paddingBottom: 16, borderBottomWidth: 1, borderColor: theme.line }}>
              <Display size={26} level={3}>
                {e.what}
              </Display>
              <Body soft>{[format.date(noon(e.on)), e.by, paid.length > 0 && b.withReceipts(paid.length, format.money(paid.reduce((n, r) => n + r.amount, 0)))].filter(Boolean).join(", ")}</Body>
              {e.note ? <Body>{e.note}</Body> : null}
              <Pictures pictures={e.pictures} what={e.what} />
              <Quiet label={b.change} more={e.what} onPress={() => setOpen(e.id)} />
            </View>
          );
        })}
    </Part>
  );
}

/** `fresh` are those that only the open form knows of yet. */
function Pictures({ pictures, what, fresh, onRemove }: { pictures: OwnPicture[]; what: string; fresh?: Attached[]; onRemove?: (p: OwnPicture) => void }) {
  const theme = useTheme();
  const { w } = useWords();
  if (!pictures.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
      {pictures.map((p, n) => (
        <View key={p.file} style={{ width: "47%" }}>
          <Image source={ownSource(p.file, fresh)} accessible accessibilityLabel={w.book.picture(n + 1, what)} alt={w.book.picture(n + 1, what)} contentFit="cover" style={{ width: "100%", aspectRatio: p.width / p.height, backgroundColor: theme.raised }} />
          {onRemove && <Quiet label={w.book.remove} more={w.book.picture(n + 1, what)} onPress={() => onRemove(p)} />}
        </View>
      ))}
    </View>
  );
}

const MOST = 20;
function EventForm({ book, event, onDone }: { book: Book; event?: BookEvent; onDone: () => void }) {
  const { w, a } = useWords();
  const b = w.book;
  const [told, setTold] = useState({ what: event?.what ?? "", on: event?.on ?? today(), by: event?.by ?? "", note: event?.note ?? "" });
  const [pictures, setPictures] = useState<OwnPicture[]>(event?.pictures ?? []);
  const [files, setFiles] = useState<Attached[]>([]);
  const [wrong, setWrong] = useState<{ what?: string; on?: string }>({});
  const [denied, setDenied] = useState(false);
  const read = useTry();
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));
  const add = (take: () => Promise<Taken[] | "denied">) =>
    read.run(async () => {
      setDenied(false);
      const got = await take();
      if (got === "denied") return setDenied(true);
      setPictures((all) => [...all, ...got.map((g) => g.picture)].slice(0, MOST));
      setFiles((all) => [...all, ...got.map((g) => g.file)]);
    });
  function save() {
    const bad = { ...(told.what.trim() ? {} : { what: b.wrong.what }), ...(told.on ? {} : { on: b.wrong.on }) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    pocket.do(
      { do: "event", event: { id: event?.id ?? newId(), bookId: book.id, what: told.what.trim(), on: told.on, ...(told.by.trim() ? { by: told.by.trim() } : {}), ...(told.note.trim() ? { note: told.note.trim() } : {}), pictures } },
      files.filter((f) => pictures.some((p) => p.file === f.name)),
    );
    onDone();
  }
  return (
    <Form
      onSave={save}
      onCancel={onDone}
      busy={read.busy}
      onRemove={
        event &&
        (() => {
          pocket.do({ do: "drop-event", id: event.id });
          onDone();
        })
      }
    >
      <Field label={b.what} value={told.what} maxLength={200} error={wrong.what} onChangeText={(what) => change({ what })} />
      <DateField label={b.on} value={told.on} error={wrong.on} onChange={(on) => change({ on })} />
      <Field label={b.by} value={told.by} maxLength={200} onChangeText={(by) => change({ by })} />
      <Field label={b.note} multiline maxLength={4000} value={told.note} onChangeText={(note) => change({ note })} />
      <Pictures pictures={pictures} fresh={files} what={told.what} onRemove={(p) => setPictures(pictures.filter((x) => x !== p))} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        <Second icon="camera" label={a.pass.camera} disabled={read.busy || pictures.length >= MOST} onPress={() => void add(() => photograph("picture"))} />
        <Second icon="pictures" label={a.pass.library} disabled={read.busy || pictures.length >= MOST} onPress={() => void add(() => pickPhotos("picture"))} />
      </View>
      {denied && <Body alert>{a.pass.denied}</Body>}
      {read.error && <Body alert>{b.fileFailed}</Body>}
    </Form>
  );
}
