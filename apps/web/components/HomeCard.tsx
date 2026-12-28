"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import type { HomeSummary } from "@ljuset/domain";
import { Altered } from "./Altered";
import { Area } from "./Area";
import { Icon } from "./Icon";
import { Morph } from "./Morph";
import { Photo } from "./Photo";
import { SaveButton } from "./SaveButton";
import { useWords } from "@/lib/words";
import css from "./HomeCard.module.css";

interface Props {
  home: HomeSummary;
  /** The first card fills the width: one strong picture at a time. */
  lead?: boolean;
  priority?: boolean;
}

export function HomeCard({ home: h, lead, priority }: Props) {
  const { say, format, routes } = useWords();
  const strip = useRef<HTMLUListElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const [at, setAt] = useState(0);
  const place = [...new Set([h.area, h.municipality])].filter(Boolean).join(", ");
  const go = (step: number) => {
    const el = strip.current!;
    el.scrollTo({ left: Math.max(0, Math.min(h.gallery.length - 1, at + step)) * el.clientWidth, behavior: "smooth" });
  };
  const sizes = lead ? "(min-width: 64rem) 66vw, 100vw" : "(min-width: 48rem) 50vw, 100vw";

  return (
    <article className={lead ? `${css.card} ${css.lead}` : css.card}>
      <div className={css.pictures}>
        <ul
          ref={strip}
          className={css.strip}
          tabIndex={0}
          aria-label={say.homes.pictures(h.address)}
          // On touch screens the pictures lie above the link so they can be swiped. A tap still opens the home.
          onClick={() => link.current?.click()}
          onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        >
          {h.gallery.map((p, i) => {
            const photo = <Photo picture={p} sizes={sizes} priority={priority && i === 0} focus={i === 0 ? h.heroFocus : undefined} />;
            return (
              <li key={p.id} aria-hidden={i !== at}>
                {i === 0 ? <Morph slug={h.slug}>{photo}</Morph> : photo}
                <Altered picture={p} place="above" />
              </li>
            );
          })}
        </ul>
        <span className={css.status} data-status={h.status}>
          {say.status[h.status]}
        </span>
        <span className={css.count} aria-hidden="true">
          {say.gallery.count(at + 1, h.gallery.length)}
        </span>
        <div className={css.steps}>
          <button type="button" onClick={() => go(-1)} disabled={at === 0} aria-label={`${say.homes.previous}, ${h.address}`}>
            <Icon name="left" />
          </button>
          <button type="button" onClick={() => go(1)} disabled={at === h.gallery.length - 1} aria-label={`${say.homes.next}, ${h.address}`}>
            <Icon name="right" />
          </button>
        </div>
        <div className={css.save}>
          <SaveButton id={h.id} address={h.address} compact />
        </div>
      </div>
      <div className={css.text}>
        <h2 className={css.address}>
          <Link ref={link} href={routes.home(h.slug)} lang="sv">{h.address}</Link>
        </h2>
        <p className="soft">{place}</p>
        {h.headline && <p className={css.headline}>{h.headline}</p>}
        {h.early !== undefined && <p className={css.early}>{h.early ? say.home.early.title(format.date(new Date(h.early))) : say.home.early.own}</p>}
        {h.price && <p className={css.price}>{format.money(h.price)}</p>}
        <ul className={css.facts}>
          {h.roomCount && <li>{say.facts.roomCount(format.decimal(h.roomCount))}</li>}
          {h.livingArea && (
            <li>
              <Area value={h.livingArea} />
            </li>
          )}
          {h.floor && <li>{say.facts.floorShort(h.floor, h.floors)}</li>}
          {h.monthlyFee && <li>{format.perMonth(h.monthlyFee)}</li>}
        </ul>
      </div>
    </article>
  );
}
