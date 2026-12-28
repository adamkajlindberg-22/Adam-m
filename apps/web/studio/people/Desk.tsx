"use client";
import { useState } from "react";
import type { ClientQuestion, DeskTask } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import { Field, useHomes } from "./common";
import { presentTo } from "../mandates/Intakes";
import { TextAnswered } from "../mandates/SaleDesk";
import { inviteFrom } from "./Invite";
import { PictureAnswer } from "../workshop/Approval";
import css from "../Studio.module.css";

export const keyOfTask = (x: DeskTask) => `${x.kind}-${x.kind === "application" ? x.application.id : x.kind === "question" ? x.question.id : x.kind === "next" ? x.card.id : x.kind === "preview-over" ? x.preview.id : x.kind === "pictures" || x.kind === "text" ? x.answer.id : x.listingId + x.day}`;

/** One thing a client is waiting for, with the answer right beside it. */
export function DeskItem({ task: x }: { task: DeskTask }) {
  const { act, busy, href, circle } = useStudio();
  const { p, m, format, locale } = useStudioWords();
  const homes = useHomes();
  const words = p.desk;
  const { approval } = workshopTexts(locale);
  switch (x.kind) {
    case "application": {
      const a = x.application;
      const tip = a.via && circle.people.find((o) => o.tip === a.via);
      const phone = /^[+\d\s()-]+$/.test(a.contact);
      return (
        <article className={css.task}>
          <h3>
            {a.name}. {words.application[a.kind]}
          </h3>
          <p>
            <a href={phone ? `tel:${a.contact.replace(/[^\d+]/g, "")}` : `mailto:${a.contact}`}>{a.contact}</a>
            <span className="soft">
              , {[format.date(new Date(a.at)), homes.address(a.listingId)].filter(Boolean).join(", ")}. {a.marketing ? p.card.marketing : p.card.noMarketing}.{tip && ` ${m.card.via(tip.name)}.`}
            </span>
          </p>
          {a.message && <p className={css.said}>{a.message}</p>}
          <p className={css.choices}>
            {a.kind === "valuation" ? (
              <a href={href("intag-nytt")} className={css.second} onClick={() => presentTo({ application: a })}>
                {m.intake.make}
              </a>
            ) : (
              <a href={href("bjud-in")} className={css.second} onClick={() => inviteFrom(a)}>
                {words.invite}
              </a>
            )}
            <button type="button" className={css.second} disabled={busy} onClick={() => act({ do: "application", id: a.id, handled: true })}>
              {words.handled}
              <span className="sr">: {a.name}</span>
            </button>
          </p>
        </article>
      );
    }
    case "question":
      return (
        <article className={css.task}>
          <h3>{(x.question.kind === "viewing" ? words.viewing : x.question.kind === "valuation" ? words.valuation : words.question)(x.person.name)}</h3>
          <p className="soft">
            {[format.date(new Date(x.question.at)), homes.address(x.question.listingId)].filter(Boolean).join(", ")}. <a href={href(`kund-${x.person.id}`)}>{p.share.card(x.person.name)}</a>
          </p>
          <p className={css.said}>{x.question.text}</p>
          {x.question.kind === "valuation" && (
            <a href={href("intag-nytt")} className={css.second} onClick={() => presentTo({ person: x.person })}>
              {m.intake.make}
            </a>
          )}
          <Answer question={x.question} />
        </article>
      );
    case "next":
      return (
        <article className={css.task}>
          <h3>{words.next(x.person.name)}</h3>
          <p>
            {x.card.next!.what}
            {x.card.next!.on && <span className="soft">, {format.date(new Date(x.card.next!.on))}</span>}
          </p>
          <p className={css.choices}>
            <button
              type="button"
              className={css.second}
              disabled={busy}
              onClick={() => {
                const { next: _done, ...card } = circle.cards.find((c) => c.id === x.card.id)!;
                void act({ do: "card", card });
              }}
            >
              {p.card.nextDone}
            </button>
            <a href={href(`kund-${x.person.id}`)} className="quiet">
              {p.share.card(x.person.name)}
            </a>
          </p>
        </article>
      );
    case "follow-up":
      return (
        <article className={css.task}>
          <h3>{words.follow(x.count, homes.address(x.listingId), format.date(new Date(`${x.day}T12:00:00Z`)))}</h3>
          <a href={href(`visning-${x.listingId}.${x.day}`)} className={css.second}>
            {words.followGo}
          </a>
        </article>
      );
    case "pictures":
      return (
        <article className={css.task}>
          <h3>{approval.desk[x.answer.says](x.answer.name, homes.address(x.listingId))}</h3>
          <PictureAnswer listingId={x.listingId} request={x.request} answer={x.answer} />
        </article>
      );
    case "text":
      return (
        <article className={css.task}>
          <h3>{m.sale.text.desk[x.answer.says](x.answer.name, homes.address(x.listingId))}</h3>
          <TextAnswered listingId={x.listingId} answer={x.answer} />
        </article>
      );
    case "preview-over":
      return (
        <article className={css.task}>
          <h3>{words.over(homes.address(x.preview.listingId))}</h3>
          <p>{words.overText}</p>
          <a href={href(`hem-${x.preview.listingId}`)} className={css.second}>
            {words.overGo}
          </a>
        </article>
      );
  }
}

export function Answer({ question }: { question: ClientQuestion }) {
  const { act, busy } = useStudio();
  const { p } = useStudioWords();
  const [text, setText] = useState("");
  return (
    <form
      className={css.sheetForm}
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void act({ do: "answer", id: question.id, text: text.trim() });
      }}
    >
      <Field label={p.desk.answer} rows={2} value={text} onChange={setText} />
      <button type="submit" className={css.second} disabled={busy || !text.trim()}>
        {p.desk.send}
      </button>
    </form>
  );
}
