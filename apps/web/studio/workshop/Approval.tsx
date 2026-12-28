"use client";
import { approvalOf, newId, picturesToAsk, sellersOf, settleAnswer, versionInUse, type HomeRecord, type PictureAnswer as Answer, type PictureRequest } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import { Thumb } from "../Thumb";
import css from "../Studio.module.css";

/** Where the seller's yes to the pictures stands, and the way to ask for it. */
export function Approval({ record }: { record: HomeRecord }) {
  const { library, circle, act, busy, href, may } = useStudio();
  const { locale, format } = useStudioWords();
  const { approval: w } = workshopTexts(locale);
  const { id } = record.stored.listing;
  if (!may("homes")) return null;
  const pictures = picturesToAsk(library, record);
  const seller = sellersOf(circle, id)[0];
  const now = approvalOf(circle, id, pictures);
  const waiting = Object.keys(record.edit.waiting ?? {}).filter((x) => versionInUse(library, record.edit.waiting, x)).length;
  const first = seller?.name.split(" ")[0] ?? "";
  const on = (iso: string) => format.date(new Date(iso));
  const brief = !now ? "" : now.answer?.says === "yes" && now.since.length ? w.brief.since : w.brief[now.answer?.says ?? "sent"];
  // Nothing new to look at means no reason to ask again.
  const settled = now && !now.since.length && now.answer?.says !== "changes";
  return (
    <details id="approval" className={css.section}>
      <summary>
        <h2>{w.title}</h2>
        <span className="soft">{brief}</span>
      </summary>
      <div className={css.sheetForm}>
        <p>{w.text}</p>
        {now && <p>{now.answer ? w[now.answer.says](now.answer.name, on(now.answer.at)) : w.sent(on(now.request.at))}</p>}
        {now?.answer && now.answer.id !== record.edit.seenAnswer ? <PictureAnswer listingId={id} request={now.request} answer={now.answer} /> : now?.answer && <Wishes answer={now.answer} request={now.request} />}
        {waiting > 0 && <p>{w.waiting(waiting)}</p>}
        {now && now.since.length > 0 && <p>{w.since(now.since.length)}</p>}
        {!seller ? (
          <p className={css.choices}>
            {w.noSeller}{" "}
            {may("clients") && (
              <a href={href("bjud-in")} className="quiet">
                {w.invite}
              </a>
            )}
          </p>
        ) : (
          !settled && (
            <button type="button" className={css.second} disabled={busy} onClick={() => void act({ do: "ask-pictures", id: newId(), listingId: id, pictures })}>
              {(now ? w.askAgain : w.ask)(pictures.length, first)}
            </button>
          )
        )}
        {now?.answer?.says === "yes" && (
          <details>
            <summary>{w.words}</summary>
            <p className={css.said}>{now.answer.text}</p>
          </details>
        )}
      </div>
    </details>
  );
}

/** An answer Adam has not taken care of: a yes puts the waiting pictures on the page, and a wish leads to the picture. */
export function PictureAnswer({ listingId, request, answer }: { listingId: string; request: PictureRequest; answer: Answer }) {
  const { library, drafts, send, busy } = useStudio();
  const { locale } = useStudioWords();
  const { approval: w } = workshopTexts(locale);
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

function Wishes({ answer, request }: { answer: Answer; request: PictureRequest }) {
  const { href, library } = useStudio();
  const { locale } = useStudioWords();
  const { darkroom } = workshopTexts(locale);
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
              {darkroom.open}
            </a>
          </div>
        </li>
      ))}
    </ul>
  );
}
