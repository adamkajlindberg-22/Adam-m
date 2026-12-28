"use client";
import { useRef, useState } from "react";
import { Zoomable } from "@/components/Gallery";
import { Icon } from "@/components/Icon";
import { Photo } from "@/components/Photo";
import { useMiddle } from "@/lib/hooks";
import type { Picture, Room } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./Walk.module.css";

const FIRST = 3;

/** Room by room, in the order one walks. The floor plan follows along and takes the visitor to any room. */
export function Walk({ rooms, plan, short }: { rooms: Room[]; plan?: Picture; short?: boolean }) {
  const { say } = useWords();
  const refs = useRef<(HTMLElement | null)[]>([]);
  const at = useMiddle(refs, rooms.length);
  const dialog = useRef<HTMLDialogElement>(null);

  const goTo = (i: number) => {
    dialog.current?.close();
    const el = refs.current[i];
    if (!el) return;
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
  };

  return (
    <section id="rummen" className={css.walk} aria-labelledby="rummen-rubrik">
      <div className={css.guide}>
        <h2 id="rummen-rubrik">{say.home.walk.title}</h2>
        {plan ? (
          <>
            <div className={css.beside}>
              <Plan plan={plan} rooms={rooms} at={at} onPick={goTo} />
              <p className="soft">{say.home.walk.planHint}</p>
            </div>
            <button type="button" className={css.openPlan} onClick={() => dialog.current?.showModal()}>
              <Icon name="plan" />
              {say.home.walk.openPlan}
            </button>
            <dialog ref={dialog} className={css.sheet} data-light="day" aria-label={say.home.walk.plan}>
              <button type="button" className={css.close} onClick={() => dialog.current?.close()} aria-label={say.nav.close}>
                <Icon name="close" />
              </button>
              <Plan plan={plan} rooms={rooms} at={at} onPick={goTo} />
              <p>{say.home.walk.planHint}</p>
            </dialog>
          </>
        ) : (
          <>
            {!short && <p className="soft">{say.home.walk.noPlan}</p>}
            <ol className={css.list}>
              {rooms.map((r, i) => (
                <li key={r.id}>
                  <button type="button" onClick={() => goTo(i)} aria-current={i === at}>
                    {r.label}
                  </button>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
      <div className={css.rooms}>
        {rooms.map((r, i) => (
          <RoomPictures key={r.id} room={r} register={(el) => void (refs.current[i] = el)} />
        ))}
      </div>
    </section>
  );
}

const shape = (p: Picture) => p.width / p.height;

/** Full rows where every picture keeps its own proportions: nothing is cut off, nothing is left over. */
function rowsOf(pictures: Picture[]): Picture[][] {
  const [first, ...rest] = pictures;
  if (!first) return [];
  const last = rest.at(-1)!;
  if (rest.length === 0) return [[first]];
  if (rest.length === 1) return shape(first) < 1 || shape(last) < 1 ? [[first, last]] : [[first], [last]];
  const rows = [[first]];
  for (let i = 0; i < rest.length; i += 2) rows.push(rest.slice(i, i + 2));
  if (rows.at(-1)!.length === 1 && shape(last) < 1) rows.at(-2)!.push(rows.pop()![0]!);
  return rows;
}

function RoomPictures({ room, register }: { room: Room; register: (el: HTMLElement | null) => void }) {
  const { say } = useWords();
  const [all, setAll] = useState(false);
  const rest = room.pictures.length - FIRST;
  const shown = all || rest <= 1 ? room.pictures : room.pictures.slice(0, FIRST);
  const more = room.pictures.slice(shown.length);
  return (
    <section ref={register} tabIndex={-1} className={css.room} aria-label={room.label}>
      <div className={css.name}>
        <h3>{room.label}</h3>
        {room.pictures.length > 1 && <p className={css.count}>{say.home.walk.count(room.pictures.length)}</p>}
      </div>
      <div className={css.pictures}>
        {rowsOf(shown).map((row) => {
          const total = row.reduce((sum, p) => sum + shape(p), 0);
          return (
            <div key={row[0]!.id} className={css.row} data-tall={total < 1}>
              {row.map((p) => {
                const share = shape(p) / total;
                return (
                  <div key={p.id} style={{ flexGrow: shape(p), aspectRatio: shape(p) }}>
                    <Zoomable picture={p} sizes={`(min-width: 64rem) ${Math.ceil(share * 60)}vw, ${Math.ceil(share * 100)}vw`} className={css.fill} />
                  </div>
                );
              })}
            </div>
          );
        })}
        {/* On a phone the room is one strip to swipe through, and the strip has them all. */}
        {more.length > 0 && (
          <div className={css.rest}>
            {more.map((p) => (
              <div key={p.id} style={{ aspectRatio: shape(p) }}>
                <Zoomable picture={p} sizes="85vw" className={css.fill} />
              </div>
            ))}
          </div>
        )}
      </div>
      {shown.length < room.pictures.length && (
        <button type="button" className={`quiet ${css.more}`} onClick={() => setAll(true)}>
          {say.home.walk.more(rest)}
        </button>
      )}
    </section>
  );
}

function Plan({ plan, rooms, at, onPick }: { plan: Picture; rooms: Room[]; at: number; onPick: (i: number) => void }) {
  const { say } = useWords();
  return (
    <div className={css.plan}>
      <Photo picture={plan} sizes="(min-width: 64rem) 34vw, 100vw" />
      {rooms.flatMap((r, i) =>
        (r.plan ?? []).map(([x, y, w, h], n) => (
          <button
            key={`${r.id}-${n}`}
            type="button"
            style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` }}
            aria-label={say.home.walk.goTo(r.label)}
            aria-current={i === at}
            // A room drawn as two areas is still one stop on the keyboard.
            tabIndex={n ? -1 : undefined}
            onClick={() => onPick(i)}
          />
        )),
      )}
    </div>
  );
}
