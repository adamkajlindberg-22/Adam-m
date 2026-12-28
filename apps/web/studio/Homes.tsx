"use client";
import { OWN, records, tasksOf } from "@ljuset/domain";
import { useStudio, useStudioWords } from "./context";
import { Thumb } from "./Thumb";
import css from "./Studio.module.css";

export function Homes() {
  const { library, href } = useStudio();
  const { t, say, format } = useStudioWords();
  const tasks = tasksOf(library);
  const order = { open: 0, draft: 1, missing: 2, hidden: 3, withdrawn: 4, away: 5 };
  const all = records(library).sort((a, b) => order[a.state] - order[b.state] || a.home.address.localeCompare(b.home.address, "sv"));
  return (
    <>
      <h1 tabIndex={-1}>{t.homes.title}</h1>
      <p className={css.choices}>
        <a href={href("ny")} className="action">
          {t.homes.add}
        </a>
        <a href={href("fil")} className="quiet">
          {t.homes.file}
        </a>
      </p>
      {!all.length && <p className="lead">{t.homes.none}</p>}
      <ul className={css.list}>
        {all.map(({ home, state, source }) => {
          const waiting = tasks.filter((x) => x.id === home.id).length;
          return (
            <li key={home.id}>
              <a href={href(`hem-${home.id}`)}>
                <Thumb id={home.hero} sizes="10rem" />
                <span className={css.what}>
                  <strong>{home.address}</strong>
                  <span>
                    {say.status[home.status]}
                    {home.price ? `, ${format.money(home.price)}` : ""}
                  </span>
                  <span className="soft">{source === OWN ? t.homes.from.own : t.homes.from.source}</span>
                </span>
                <span className={css.state}>
                  <span data-state={state}>{t.homes.states[state]}</span>
                  {!home.hero && <span className="soft">{t.homes.noPicture}</span>}
                  {waiting > 0 && <span>{t.homes.waiting(waiting)}</span>}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}
