"use client";
import Link from "next/link";
import { useMemo, useRef } from "react";
import { Altered } from "@/components/Altered";
import { Area } from "@/components/Area";
import { Photo } from "@/components/Photo";
import { PortalMap } from "@/components/PortalMap";
import { useMiddle } from "@/lib/hooks";
import type { HomeSummary } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./Place.module.css";

/** The map flies from home to home while the visitor reads. */
export function Place({ homes }: { homes: HomeSummary[] }) {
  const { say, format, routes } = useWords();
  const placed = homes.filter((h) => h.position);
  const steps = useRef<(HTMLElement | null)[]>([]);
  const at = useMiddle(steps, placed.length + 1);
  const points = useMemo(() => homes.flatMap((h) => (h.position ? [{ id: h.id, label: h.address, ...h.position }] : [])), [homes]);

  return (
    <section className={css.place} aria-labelledby="platsen">
      <div className={css.stage}>
        <PortalMap points={points} active={placed[at - 1]?.id} besideCard className={css.map} />
      </div>
      <div className={css.steps}>
        <div ref={(el) => void (steps.current[0] = el)} className={css.stop}>
          <div className={css.intro}>
            <h2 id="platsen">{say.entrance.place.title}</h2>
            <p className="lead">{say.entrance.place.text}</p>
          </div>
        </div>
        {placed.map((h, i) => (
          <div key={h.id} ref={(el) => void (steps.current[i + 1] = el)} className={css.stop}>
          <article className={css.step} data-active={at === i + 1}>
            <div className={css.picture}>
              <Photo picture={h.hero} sizes="(min-width: 48rem) 26rem, 60vw" focus={h.heroFocus} alt="" />
              <Altered picture={h.hero} />
            </div>
            <div className={css.words}>
              <p className={css.status}>{say.status[h.status]}</p>
              <h3>
                <Link href={routes.home(h.slug)} lang="sv">{h.address}</Link>
              </h3>
              <p className="soft">{[...new Set([h.area, h.municipality])].filter(Boolean).join(", ")}</p>
              <p className={css.facts}>
                {h.price && <span>{format.money(h.price)}</span>}
                {h.roomCount && <span>{say.facts.roomCount(format.decimal(h.roomCount))}</span>}
                {h.livingArea && <Area value={h.livingArea} />}
              </p>
            </div>
          </article>
          </div>
        ))}
      </div>
    </section>
  );
}
