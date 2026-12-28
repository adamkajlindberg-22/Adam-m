"use client";
import Link from "next/link";
import { useRef } from "react";
import { Area } from "@/components/Area";
import { Altered } from "@/components/Altered";
import { Photo } from "@/components/Photo";
import { useReducedMotion, useSectionProgress } from "@/lib/hooks";
import type { EntranceView } from "@ljuset/domain";
import { fullScreen } from "@/lib/src";
import { useWords } from "@/lib/words";
import css from "./Threshold.module.css";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const part = (p: number, from: number, to: number) => Math.min(1, Math.max(0, (p - from) / (to - from)));
const ease = (t: number) => t * t * (3 - 2 * t);

/** The visitor walks through a real doorway in the home. The scroll is the pace of the steps. */
export function Threshold({ threshold: t }: { threshold: EntranceView["threshold"] }) {
  const { say, format, routes } = useWords();
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const hall = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [dx, dy, dw, dh] = t.door;
  const focus: [number, number] = [dx + dw / 2, dy + dh / 2];

  useSectionProgress(section, !reduced, (progress) => {
    const box = stage.current;
    if (!box || !hall.current || !room.current || !words.current) return;
    const W = box.clientWidth;
    const H = box.clientHeight;
    const p = ease(part(progress, 0.04, 0.8));

    // Where object-fit: cover has put the doorway on this very screen.
    const s = Math.max(W / t.from.width, H / t.from.height);
    const left = (W - t.from.width * s) * (focus[0] / 100);
    const top = (H - t.from.height * s) * (focus[1] / 100);
    const door = {
      x: left + (dx / 100) * t.from.width * s,
      y: top + (dy / 100) * t.from.height * s,
      w: (dw / 100) * t.from.width * s,
      h: (dh / 100) * t.from.height * s,
    };
    const cx = door.x + door.w / 2;
    const cy = door.y + door.h / 2;
    const full = Math.max(W / door.w, H / door.h);
    // Even steps in scale feel like even steps on the floor.
    const k = full ** p;
    const x = mix(cx, W / 2, p);
    const y = mix(cy, H / 2, p);

    hall.current.style.transform = `translate(${x - cx * k}px, ${y - cy * k}px) scale(${k})`;
    const inset = [y - (door.h * k) / 2, W - (x + (door.w * k) / 2), H - (y + (door.h * k) / 2), x - (door.w * k) / 2].map((v) => `${Math.max(0, v)}px`);
    room.current.style.clipPath = `inset(${inset.join(" ")})`;
    room.current.style.opacity = String(part(progress, 0.05, 0.22));
    (room.current.firstElementChild as HTMLElement).style.transform = `scale(${mix(1.25, 1, p)})`;
    const told = part(progress, 0.78, 0.92);
    words.current.style.opacity = String(told);
    words.current.style.visibility = told ? "visible" : "hidden";
  });

  const h = t.home;
  return (
    <section ref={section} className={css.threshold} aria-label={h.address}>
      <div ref={stage} className={css.stage}>
        <div ref={hall} className={css.hall}>
          <Photo picture={t.from} sizes={fullScreen()} focus={focus} />
          <Altered picture={t.from} />
        </div>
        <div ref={room} className={css.room}>
          <Photo picture={t.to} sizes={fullScreen()} focus={t.toFocus} />
          <Altered picture={t.to} />
        </div>
        <div ref={words} className={css.words}>
          <p>{say.status[h.status]}</p>
          <h2 lang="sv">{h.address}</h2>
          <p className={css.line}>
            {[h.area, h.price && format.money(h.price), h.roomCount && say.facts.roomCount(format.decimal(h.roomCount))].filter(Boolean).map((v) => (
              <span key={String(v)}>{v}</span>
            ))}
            {h.livingArea && <Area value={h.livingArea} />}
          </p>
          <Link href={routes.home(h.slug)} className="quiet">
            {say.entrance.threshold.enter(h.address)}
          </Link>
        </div>
      </div>
    </section>
  );
}
