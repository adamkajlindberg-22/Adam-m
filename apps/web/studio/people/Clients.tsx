"use client";
import { useId, useState } from "react";
import { clearDue, keyState, type Person } from "@ljuset/domain";
import { useStudio, useStudioWords } from "../context";
import { IntakeList } from "../mandates/Intakes";
import { WaitForYes } from "./common";
import css from "../Studio.module.css";

export function Clients() {
  const { circle, href, may } = useStudio();
  const { p, m, format } = useStudioWords();
  const [search, setSearch] = useState("");
  const id = useId();
  const now = new Date().toISOString();
  const words = p.clients;
  const digits = (t: string) => t.replace(/\D/g, "").replace(/^(46|0)/, "");
  const wanted = search.trim().toLowerCase();
  const matches = (x: Person) => !wanted || `${x.name} ${x.email ?? ""}`.toLowerCase().includes(wanted) || (digits(wanted).length > 2 && digits(x.phone ?? "").includes(digits(wanted)));
  const people = clearDue(circle, now).people.filter((x) => !x.roles.includes("owner")).sort((a, b) => (b.seenAt ?? b.createdAt).localeCompare(a.seenAt ?? a.createdAt));
  const found = people.filter(matches);
  const isStaff = (x: Person) => x.roles.includes("assistant");
  const isGuest = (x: Person) => !isStaff(x) && x.roles.every((r) => r === "viewing");
  const groups = [
    [words.known, found.filter((x) => !isStaff(x) && !isGuest(x))],
    [words.guests, found.filter(isGuest)],
    [words.staff, found.filter(isStaff)],
  ] as const;
  if (!may("clients")) return null;
  return (
    <>
      <h1 tabIndex={-1}>{words.title}</h1>
      <p className={css.choices}>
        <a href={href("bjud-in")} className="action">
          {words.invite}
        </a>
        <a href={href("intag-nytt")} className={css.second}>
          {m.intake.create}
        </a>
      </p>
      <WaitForYes />
      {circle.intakes.length > 0 && !search && (
        <section className={css.people}>
          <h2>{m.intake.list}</h2>
          <IntakeList />
        </section>
      )}
      {people.length > 5 && (
        <div className={css.field}>
          <label htmlFor={id}>{words.search}</label>
          <input id={id} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}
      {!people.length && <p className="lead">{words.none}</p>}
      {people.length > 0 && !found.length && <p role="status">{words.noMatch}</p>}
      {groups.map(
        ([title, list]) =>
          list.length > 0 && (
            <section key={title} className={css.people}>
              <h2>{title}</h2>
              <ul>
                {list.map((x) => {
                  const key = keyState(circle, x.id, now).state;
                  return (
                    <li key={x.id}>
                      <a href={href(`kund-${x.id}`)}>
                        <strong>{x.name}</strong>
                        <span className="soft">{[...new Set(x.roles)].map((r) => p.roles[r]).join(", ")}</span>
                        <span className="soft">
                          {x.state !== "active" ? <b data-state={x.state}>{words.state[x.state]}</b> : x.seenAt ? words.seen(format.date(new Date(x.seenAt))) : key === "waiting" || key === "expired" ? words.key[key] : words.never}
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
      )}
    </>
  );
}
