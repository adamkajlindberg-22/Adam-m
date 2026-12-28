import { useState } from "react";
import { View } from "react-native";
import { newId, type Book, type Reminder } from "@ljuset/domain";
import { DateField } from "@/components/date-field";
import { useTheme, useWords } from "@/settings";
import { pocket, useMe } from "@/state";
import { Body, Choice, Display, Field, Part, Quiet, Second } from "@/ui";
import { Form, noon, today } from "./book-form";

/** What should not be forgotten. The portal tells the owner on the day, in the way they have chosen. */
export function Reminders({ book }: { book: Book }) {
  const theme = useTheme();
  const { w, format } = useWords();
  const b = w.book;
  const { circle } = useMe();
  const [open, setOpen] = useState<string>();
  const all = circle.reminders.filter((r) => r.bookId === book.id).sort((x, y) => x.on.localeCompare(y.on));
  const day = today();
  const ideas = b.ideas.filter(([what]) => !all.some((r) => r.what === what));
  return (
    <Part title={b.reminders} gap={20}>
      {!all.length && <Body soft>{b.remindersNone}</Body>}
      {all.map((r) =>
        open === r.id ? (
          <ReminderForm key={r.id} book={book} reminder={r} onDone={() => setOpen(undefined)} />
        ) : (
          <View key={r.id} style={{ gap: 2, paddingBottom: 12, borderBottomWidth: 1, borderColor: theme.line }}>
            <Body strong>{r.what}</Body>
            <Body soft={r.on > day}>{`${r.on <= day ? b.due : b.onDay(format.date(noon(r.on)))}. ${b.often[r.every ?? 0] ?? b.often[12]!}`}</Body>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 24, rowGap: 8 }}>
              {r.on <= day && <Second icon="check" label={b.did} accessibilityLabel={`${b.did}: ${r.what}`} onPress={() => pocket.do({ do: "reminder-done", id: r.id })} />}
              <Quiet label={b.change} more={r.what} onPress={() => setOpen(r.id)} />
            </View>
          </View>
        ),
      )}
      {ideas.length > 0 && (
        <View style={{ gap: 12 }}>
          <Display size={24} level={3}>
            {b.suggestions}
          </Display>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {ideas.map(([what, every]) => (
              <Second key={what} label={what} onPress={() => pocket.do({ do: "reminder", reminder: { id: newId(), bookId: book.id, what, on: day, every } })} />
            ))}
          </View>
        </View>
      )}
      {open === "new" ? <ReminderForm book={book} onDone={() => setOpen(undefined)} /> : <Quiet label={b.addReminder} onPress={() => setOpen("new")} />}
    </Part>
  );
}

function ReminderForm({ book, reminder, onDone }: { book: Book; reminder?: Reminder; onDone: () => void }) {
  const { w } = useWords();
  const b = w.book;
  const [told, setTold] = useState({ what: reminder?.what ?? "", on: reminder?.on ?? today(), every: reminder?.every ?? 0 });
  const [wrong, setWrong] = useState<{ what?: string; on?: string }>({});
  const change = (next: Partial<typeof told>) => (setTold({ ...told, ...next }), setWrong({}));
  function save() {
    const bad = { ...(told.what.trim() ? {} : { what: b.wrong.what }), ...(told.on ? {} : { on: b.wrong.on }) };
    setWrong(bad);
    if (Object.keys(bad).length) return;
    pocket.do({ do: "reminder", reminder: { id: reminder?.id ?? newId(), bookId: book.id, what: told.what.trim(), on: told.on, ...(told.every ? { every: told.every } : {}) } });
    onDone();
  }
  return (
    <Form
      onSave={save}
      onCancel={onDone}
      onRemove={
        reminder &&
        (() => {
          pocket.do({ do: "drop-reminder", id: reminder.id });
          onDone();
        })
      }
    >
      <Field label={b.what} value={told.what} maxLength={200} error={wrong.what} onChangeText={(what) => change({ what })} />
      <DateField label={b.on} value={told.on} error={wrong.on} onChange={(on) => change({ on })} />
      <Choice label={b.every} value={told.every} onChange={(every) => change({ every })} options={Object.entries(b.often).map(([v, label]) => ({ value: Number(v), label }))} />
    </Form>
  );
}
