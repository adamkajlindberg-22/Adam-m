"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { Cards } from "@ljuset/domain";
import type { NearPlaces } from "@ljuset/domain/areas";
import { sellingTexts } from "@ljuset/i18n/selling";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { routes as base } from "@/lib/routes";
import { Questions } from "../Questions";
import { useMe } from "../me";
import { useClientWords } from "../words";
import { Presentation } from "./Presentation";
import css from "../Client.module.css";

/** The presentation Adam has made for whoever is signed in, with a way to ask him something. */
export function PresentationView({ portal, near, now }: { portal: Cards; near: Record<string, NearPlaces>; now: string }) {
  const { locale, routes } = useClientWords();
  const { person, circle, gateway, send } = useMe();
  const { presentation: w, room } = sellingTexts(locale);
  const all = useMemo(() => circle.intakes.toSorted((a, b) => b.sentAt!.localeCompare(a.sentAt!)), [circle.intakes]);
  const [picked, setPicked] = useState<string>();
  const intake = all.find((i) => i.id === picked) ?? all[0];
  const first = intake && !intake.openedAt ? intake.id : undefined;
  // Adam sees that it has been opened, and nothing about what was read or for how long.
  useEffect(() => void (first && send({ do: "opened", id: first })), [first, send]);
  if (!person || !intake) return null;
  return (
    <>
      <Header here={base.presentation} />
      <main id="innehall">
        <Presentation key={intake.id} intake={intake} name={person.name} agent={portal.agent} example={portal.homes.find((h) => h.id === intake.example)} near={near[intake.id]} now={now} file={gateway.file}>
          <div className={css.room}>
            <Questions homes={portal.homes} about="" title={w.next} text={w.nextText} />
            {!circle.books.length && (
              <section className={css.part}>
                <h2>{room.book.title}</h2>
                <p className="lead">{w.book}</p>
                <p>
                  <Link href={routes.book} className={css.second}>
                    {room.book.start}
                  </Link>
                </p>
              </section>
            )}
            {all.length > 1 && (
              <section className={css.part}>
                <h2>{w.others}</h2>
                <ul className={css.lines}>
                  {all
                    .filter((i) => i !== intake)
                    .map((i) => (
                      <li key={i.id}>
                        <button type="button" className="quiet" onClick={() => (setPicked(i.id), scrollTo(0, 0))}>
                          {i.address}
                        </button>
                      </li>
                    ))}
                </ul>
              </section>
            )}
          </div>
        </Presentation>
      </main>
      <Footer agent={portal.agent} syncedAt={portal.syncedAt} />
    </>
  );
}
