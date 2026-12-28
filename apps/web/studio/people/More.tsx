"use client";
import { isOwner } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import css from "../Studio.module.css";

/** The views that have no tab of their own, as address, name and what they are for. */
export function usePages() {
  const { me, may } = useStudio();
  const { t, p, m } = useStudioWords();
  const words = p.more;
  return [
    ["morgon", m.letter.title, m.letter.open],
    ...(isOwner(me) ? [["mal", m.goals.title, m.goals.text]] : []),
    ...(may("homes") ? [["profil", t.profile.title, words.profileText], ["hamtningar", t.log.title, words.logText]] : []),
    ...(may("clients") || may("viewings") ? [["utskick", words.outbox, words.outboxText]] : []),
    ...(may("homes") ? [["kunskap", words.knowledge, words.knowledgeText]] : []),
    ...(isOwner(me) ? [["regler", words.rules, words.rulesText]] : []),
    ["sakerhet", words.security, words.securityText],
  ] as [string, string, string][];
}

export function More() {
  const { href } = useStudio();
  const { p } = useStudioWords();
  const words = p.more;
  const list = usePages();
  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      <section className={css.people}>
        <ul data-plain="">
          {list.map(([to, name, text]) => (
            <li key={to}>
              <a href={href(to)}>
                <strong>{name}</strong>
                <span className="soft">{text}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
