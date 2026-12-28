"use client";
import { settleAnswer, type PictureAnswer as Answer, type PictureRequest, type TextAnswer } from "@ljuset/domain";
import { answerTexts } from "@ljuset/i18n/answers";
import { useStudio, useStudioWords } from "../context";
import { Thumb } from "../Thumb";
import css from "../Studio.module.css";

/** An answer Adam has not taken care of: a yes puts the waiting pictures on the page, and a wish leads to the picture. */
export function PictureAnswer({ listingId, request, answer }: { listingId: string; request: PictureRequest; answer: Answer }) {
  const { library, drafts, send, busy } = useStudio();
  const { locale } = useStudioWords();
  const { approval: w } = answerTexts(locale);
  const edit = library.edits.find((e) => e.id === listingId) ?? { id: listingId };
  const next = settleAnswer(edit, request, answer);
  const shown = answer.says === "yes" ? Object.keys(edit.waiting ?? {}).length - Object.keys(next.waiting ?? {}).length : 0;
  const settle = () => {
    const draft = drafts.get(listingId);
    if (draft) drafts.set(listingId, { ...draft, edit: settleAnswer(draft.edit, request, answer) });
    void send({ do: "edit", edit: next });
  };
  return (
    <>
      <Wishes answer={answer} request={request} />
      <button type="button" className={css.second} disabled={busy} onClick={settle}>
        {shown ? w.show(shown) : w.seen}
      </button>
    </>
  );
}

/** What the seller wants changed, picture by picture. */
export function Wishes({ answer, request }: { answer: Answer; request: PictureRequest }) {
  const { href, library } = useStudio();
  const { locale } = useStudioWords();
  const { edit } = answerTexts(locale);
  const notes = Object.entries(answer.notes).filter(([id]) => library.media[id]);
  if (!notes.length) return null;
  return (
    <ul className={css.wishes}>
      {notes.map(([id, note]) => (
        <li key={id}>
          <Thumb id={request.pictures.find((p) => p.id === id)?.version ?? id} sizes="7.5rem" />
          <div>
            <p className={css.said}>{note}</p>
            <a href={href(`bild-${request.listingId}.${id}`)} className="quiet">
              {edit}
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** An answer about the words that Adam has not taken care of. */
export function TextAnswered({ listingId, answer }: { listingId: string; answer: TextAnswer }) {
  const { library, drafts, send, busy, href } = useStudio();
  const { m } = useStudioWords();
  const w = m.sale.text;
  const edit = library.edits.find((e) => e.id === listingId) ?? { id: listingId };
  const settle = () => {
    const draft = drafts.get(listingId);
    if (draft) drafts.set(listingId, { ...draft, edit: { ...draft.edit, seenText: answer.id } });
    void send({ do: "edit", edit: { ...edit, seenText: answer.id } });
  };
  return (
    <>
      {answer.note && <p className={css.said}>{answer.note}</p>}
      <p className={css.choices}>
        {answer.says === "changes" && (
          <a href={href(`text-${listingId}`)} className={css.second}>
            {w.open}
          </a>
        )}
        <button type="button" className={css.second} disabled={busy} onClick={settle}>
          {w.seen}
        </button>
      </p>
    </>
  );
}
