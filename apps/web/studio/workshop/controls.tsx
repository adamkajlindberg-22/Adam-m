"use client";
import { useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { useStudioWords } from "../context";
import css from "./controls.module.css";

export function Slider({ name, value, min = -100, max = 100, step = 1, unit = "", onChange }: { name: string; value: number; min?: number; max?: number; step?: number; unit?: string; onChange(v: number): void }) {
  const { format, t } = useStudioWords();
  const id = useId();
  return (
    <div className={css.slider}>
      <label htmlFor={id}>{name}</label>
      <output htmlFor={id}>{value ? `${value > 0 && min < 0 ? "+" : ""}${format.decimal(value)}${unit}` : `0${unit}`}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} data-middle={min < 0 || undefined} style={{ "--part": (value - min) / (max - min) } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => min < 0 && onChange(0)} title={t.undo} />
    </div>
  );
}

/** A few choices beside each other, one of them made. */
export function Choice<T extends string>({ name, options, value, onChange, disabled }: { name: string; options: (readonly [T, string])[]; value?: T; onChange(v: T): void; disabled?: boolean }) {
  return (
    <fieldset className={css.swatches} disabled={disabled}>
      <legend className="sr">{name}</legend>
      {options.map(([v, say]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {say}
        </button>
      ))}
    </fieldset>
  );
}

const moved = <T,>(list: T[], from: number, to: number): T[] => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

/** A list to put in order: drag by the handle, press the arrows, or use the arrow keys on the handle. */
export function Order<T extends { id: string }>({ items, name, words, onChange, children, extra }: { items: T[]; name(item: T): string; words: { up(n: string): string; down(n: string): string; drag(n: string): string; at(n: string, i: number, of: number): string }; onChange(items: T[]): void; children(item: T, i: number): ReactNode; extra?(item: T, i: number): ReactNode }) {
  const list = useRef<HTMLOListElement>(null);
  const [held, setHeld] = useState<string>();
  const [said, setSaid] = useState("");
  const go = (from: number, to: number) => {
    if (to < 0 || to >= items.length || to === from) return;
    onChange(moved(items, from, to));
    setSaid(words.at(name(items[from]!), to + 1, items.length));
  };
  return (
    <>
      <ol ref={list} className={css.order}>
        {items.map((item, i) => (
          <li key={item.id} data-held={held === item.id || undefined}>
            <button
              type="button"
              className={css.handle}
              aria-label={words.drag(name(item))}
              onKeyDown={(e) => {
                const by = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
                if (!by) return;
                e.preventDefault();
                go(i, i + by);
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                setHeld(item.id);
              }}
              onPointerMove={(e) => {
                if (held !== item.id) return;
                const rows = [...list.current!.children].map((el) => el.getBoundingClientRect());
                const over = rows.findIndex((r) => e.clientY >= r.top && e.clientY < r.bottom);
                // Rows of different height: only when the middle of the other is passed, or they would jump back and forth.
                if (over < 0 || over === i) return;
                const middle = rows[over]!.top + rows[over]!.height / 2;
                if (over > i ? e.clientY > middle : e.clientY < middle) go(i, over);
              }}
              onPointerUp={() => setHeld(undefined)}
              onPointerCancel={() => setHeld(undefined)}
            >
              <Icon name="grip" />
            </button>
            <div className={css.item}>{children(item, i)}</div>
            <div className={css.moves}>
              {extra?.(item, i)}
              <button type="button" disabled={i === 0} aria-label={words.up(name(item))} onClick={() => go(i, i - 1)}>
                <Icon name="up" />
              </button>
              <button type="button" disabled={i === items.length - 1} aria-label={words.down(name(item))} onClick={() => go(i, i + 1)}>
                <Icon name="down" />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <p className="sr" role="status">
        {said}
      </p>
    </>
  );
}
