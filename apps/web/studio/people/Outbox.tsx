"use client";
import { useStudio, useStudioWords } from "../context";
import { useHomes } from "./common";
import css from "../Studio.module.css";

/** What would have gone out. Nothing leaves the portal before Adam has chosen who sends his e-mail and text messages. */
export function Outbox() {
  const { circle, gateway } = useStudio();
  const { p, moment } = useStudioWords();
  const homes = useHomes();
  const words = p.outbox;
  const now = Date.now();
  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      <p className="lead">{words.text}</p>
      {!circle.messages.length && <p>{words.none}</p>}
      <ul className={css.log}>
        {[...circle.messages].reverse().map((m) => {
          const person = circle.people.find((x) => x.id === m.personId);
          return (
            <li key={m.id}>
              <time dateTime={m.at}>{moment(m.at)}</time>
              <div className={css.stackTight}>
                <p>
                  <strong>{words.kinds[m.kind]}</strong>
                  {m.listingId && `, ${homes.address(m.listingId)}`}
                  <br />
                  <span className="soft">
                    {person?.name}. {m.channel === "push" ? words.toApp : words.to(m.to)}
                    {m.sentAt && `. ${words.sent(moment(m.sentAt))}`}
                  </span>
                </p>
                {m.kind === "signin" && m.text && now - Date.parse(m.at) < 15 * 60_000 && (
                  <a href={gateway.keyUrl(m.text, person?.language ?? "sv")} className="quiet" onClick={(e) => gateway.tryKey && (e.preventDefault(), gateway.tryKey(m.text!, person?.language ?? "sv"))}>
                    {words.open}
                  </a>
                )}
                {m.kind === "followup" && <p className={css.said}>{m.text}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
