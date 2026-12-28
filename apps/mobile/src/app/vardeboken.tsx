import { useRef, useState, type ComponentRef } from "react";
import type { ScrollView } from "react-native";
import { MOST_BOOKS, saleRulesOn } from "@ljuset/domain";
import { Door } from "@/client/door";
import { Screen } from "@/screen";
import { useWords } from "@/settings";
import { BookForm, BookSettings, Sell } from "@/selling/book-about";
import { today } from "@/selling/book-form";
import { Events } from "@/selling/events";
import { Receipts } from "@/selling/receipts";
import { Reminders } from "@/selling/reminders";
import { useApp, useMe } from "@/state";
import { Body, Choice, Display, Part } from "@/ui";

/** A home's life in one place. It belongs to whoever lives there, and Adam sees that it exists and nothing more. */
export default function BookPage() {
  const { w, t } = useWords();
  const b = w.book;
  const { portal } = useApp();
  const { circle, person } = useMe();
  const [picked, setPicked] = useState<string>();
  const [adding, setAdding] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  if (!person) return <Door title={b.title} text={t.signIn.needed} />;
  const book = circle.books.find((x) => x.id === picked) ?? circle.books[0];
  const top = () => scroll.current?.scrollTo({ y: 0, animated: false });
  return (
    <Screen refresh ref={scroll}>
      <Part gap={12}>
        <Display size={52} level={1}>
          {book && !adding ? book.address : b.title}
        </Display>
        <Body lead>{b.lead}</Body>
        <Body soft>{b.mine}</Body>
        {circle.books.length > 1 && !adding && <Choice label={b.choose} value={book!.id} onChange={setPicked} options={circle.books.map((x) => ({ value: x.id, label: x.address }))} />}
      </Part>
      {!book || adding ? (
        <Part title={b.start}>
          <BookForm
            onCancel={book && (() => setAdding(false))}
            onDone={(made) => {
              setAdding(false);
              setPicked(made);
              top();
            }}
          />
        </Part>
      ) : (
        <Open key={book.id} id={book.id} rules={saleRulesOn(today(), portal?.guide?.rates)} onAnother={circle.books.length < MOST_BOOKS ? () => (setAdding(true), top()) : undefined} />
      )}
    </Screen>
  );
}

function Open({ id, rules, onAnother }: { id: string; rules: ReturnType<typeof saleRulesOn>; onAnother?: () => void }) {
  const { circle } = useMe();
  const book = circle.books.find((b) => b.id === id)!;
  const receipts = circle.receipts.filter((r) => r.bookId === id);
  const events = circle.bookEvents.filter((e) => e.bookId === id);
  return (
    <>
      <Receipts book={book} receipts={receipts} events={events} rules={rules} />
      <Events book={book} events={events} receipts={receipts} />
      <Reminders book={book} />
      <Sell book={book} />
      <BookSettings book={book} onAnother={onAnother} />
    </>
  );
}
