"use client";
import { approvalOf, newId, picturesToAsk, sellersOf, versionInUse, type HomeRecord } from "@ljuset/domain";
import { answerTexts } from "@ljuset/i18n/answers";
import { useStudio, useStudioWords } from "../context";
import { PictureAnswer, Wishes } from "../people/Answers";
import css from "../Studio.module.css";

/** Where the seller's yes to the pictures stands, and the way to ask for it. */
export function Approval({ record }: { record: HomeRecord }) {
  const { library, circle, act, busy, href, may } = useStudio();
  const { locale, format } = useStudioWords();
  const { approval: w } = answerTexts(locale);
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
