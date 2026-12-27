"use client";
import Link from "next/link";
import { useState } from "react";
import { sv } from "@ljuset/i18n";
import { DayArc } from "@/components/DayArc";
import { Header } from "@/components/Header";
import { Photo } from "@/components/Photo";
import { heroPreloadScript } from "@/lib/light-script";
import type { EntranceView } from "@ljuset/domain";
import { routes } from "@/lib/routes";
import { fullScreen, srcOf, srcSetOf } from "@/lib/src";
import css from "./Opening.module.css";

const LIGHTS = ["dawn", "day", "dusk", "night"] as const;

export function Opening({ lights }: { lights: EntranceView["lights"] }) {
  const [live, setLive] = useState(false);
  const wake = () => {
    if (live) return;
    setLive(true);
    for (const l of LIGHTS) new Image().src = srcOf(lights[l].picture, Math.min(1600, innerWidth * devicePixelRatio));
  };
  return (
    <section className={css.opening} data-live={live}>
      <script
        dangerouslySetInnerHTML={{ __html: heroPreloadScript(Object.fromEntries(LIGHTS.map((l) => [l, { srcSet: srcSetOf(lights[l].picture), sizes: fullScreen(lights[l].zoom) }]))) }}
      />
      <div className={css.pictures}>
        {LIGHTS.map((l) => {
          const shot = lights[l];
          return (
            <div key={l} className={css.shot} data-phase={l}>
              <Photo
                picture={shot.picture}
                sizes={fullScreen(shot.zoom)}
                focus={shot.focus}
                style={{ transformOrigin: `${shot.focus[0]}% ${shot.focus[1]}%`, ["--zoom" as string]: shot.zoom ?? 1 }}
              />
            </div>
          );
        })}
      </div>
      <Header over />
      <div className={css.words}>
        <h1>{sv.entrance.line}</h1>
        <Link href={routes.homes} className="quiet">
          {sv.entrance.toHomes}
        </Link>
      </div>
      <DayArc onTouch={wake} />
    </section>
  );
}
