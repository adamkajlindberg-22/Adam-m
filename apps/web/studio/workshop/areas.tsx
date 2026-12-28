"use client";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as Press, type ReactNode } from "react";
import type { Box, Spot, TextMark } from "@ljuset/domain";
import css from "./Darkroom.module.css";

const within = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));
const spotOf = (e: { clientX: number; clientY: number }, el: Element): Spot => {
  const r = el.getBoundingClientRect();
  return [within(((e.clientX - r.left) / r.width) * 100), within(((e.clientY - r.top) / r.height) * 100)];
};
const between = (a: Spot, b: Spot): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
export const boxAt = ([x, y]: Spot, w: number, h: number): Box => [within(x - w / 2, 0, 100 - w), within(y - h / 2, 0, 100 - h), w, h];
const placed = (b: Box): CSSProperties => ({ left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%` });
export const cornersOf = ([x, y, w, h]: Box): Spot[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
export const boxAround = (area: Spot[]): Box => {
  const [xs, ys] = [area.map((s) => s[0]), area.map((s) => s[1])];
  return between([Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]);
};

/** Follows one finger until it is lifted. */
function follow(e: Press, el: Element, move: (at: Spot) => void, end?: (at: Spot, moved: boolean) => void) {
  e.preventDefault();
  e.stopPropagation();
  const target = e.currentTarget as Element;
  const [x, y] = [e.clientX, e.clientY];
  let moved = false;
  target.setPointerCapture(e.pointerId);
  const go = (ev: globalThis.PointerEvent) => {
    moved ||= Math.hypot(ev.clientX - x, ev.clientY - y) > 6;
    if (moved) move(spotOf(ev, el));
  };
  const stop = (ev: globalThis.PointerEvent) => {
    target.removeEventListener("pointermove", go as EventListener);
    target.removeEventListener("pointerup", stop as EventListener);
    target.removeEventListener("pointercancel", stop as EventListener);
    if (ev.type === "pointerup") end?.(spotOf(ev, el), moved);
  };
  target.addEventListener("pointermove", go as EventListener);
  target.addEventListener("pointerup", stop as EventListener);
  target.addEventListener("pointercancel", stop as EventListener);
}
/** One step with an arrow key, or nothing for another key. */
const arrow = (e: KeyboardEvent): Spot | undefined => {
  const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Spot>)[e.key];
  if (by) e.preventDefault();
  return by;
};
const removes = (e: KeyboardEvent) => (e.key === "Delete" || e.key === "Backspace") && (e.preventDefault(), true);

export interface Area {
  id: string;
  name: string;
  box: Box;
}
interface BoxesProps {
  items: Area[];
  chosen?: string;
  onChoose(id: string): void;
  onChange(id: string, box: Box): void;
  onRemove(id: string): void;
  /** A new box, drawn with a finger or put down with a tap. */
  onDraw(box: Box): void;
  /** How large a box is when it is put down with a tap. */
  tap: [number, number];
}
/** Boxes to draw, move and pull. Everything a finger can do can also be done with a tap or with the keyboard. */
export function Boxes({ items, chosen, onChoose, onChange, onRemove, onDraw, tap }: BoxesProps) {
  const ground = useRef<HTMLDivElement>(null);
  const [drawing, setDrawing] = useState<Box>();
  const start = (e: Press) => {
    if (e.button) return;
    const from = spotOf(e, ground.current!);
    follow(e, ground.current!, (at) => setDrawing(between(from, at)), (at, moved) => {
      setDrawing(undefined);
      const box = between(from, at);
      if (moved && box[2] > 1 && box[3] > 1) onDraw(box);
      else if (chosen) onChange(chosen, boxAt(at, ...sizeOf(items.find((i) => i.id === chosen)!.box)));
      else onDraw(boxAt(at, ...tap));
    });
  };
  const nudge = (item: Area) => (e: KeyboardEvent) => {
    if (removes(e)) return onRemove(item.id);
    const by = arrow(e);
    if (!by) return;
    const [x, y, w, h] = item.box;
    onChange(item.id, e.shiftKey ? [x, y, within(w + by[0], 1, 100 - x), within(h + by[1], 1, 100 - y)] : [within(x + by[0], 0, 100 - w), within(y + by[1], 0, 100 - h), w, h]);
  };
  return (
    <div ref={ground} className={css.areas} data-draws onPointerDown={start}>
      {items.map((item) => (
        <div key={item.id} className={css.area} data-chosen={item.id === chosen || undefined} style={placed(item.box)}>
          <button
            type="button"
            aria-label={item.name}
            aria-pressed={item.id === chosen}
            onFocus={() => onChoose(item.id)}
            onKeyDown={nudge(item)}
            onPointerDown={(e) => {
              onChoose(item.id);
              const from = spotOf(e, ground.current!);
              const [x, y, w, h] = item.box;
              follow(e, ground.current!, (at) => onChange(item.id, [within(x + at[0] - from[0], 0, 100 - w), within(y + at[1] - from[1], 0, 100 - h), w, h]));
            }}
          />
          {item.id === chosen &&
            [0, 2].map((n) => (
              <i
                key={n}
                data-corner={n}
                onPointerDown={(e) => {
                  const still = cornersOf(item.box)[(n + 2) % 4]!;
                  follow(e, ground.current!, (at) => {
                    const b = between(still, at);
                    onChange(item.id, [b[0], b[1], Math.max(1, b[2]), Math.max(1, b[3])]);
                  });
                }}
              />
            ))}
        </div>
      ))}
      {drawing && <div className={css.area} data-chosen style={placed(drawing)} />}
    </div>
  );
}
const sizeOf = (b: Box): [number, number] => [b[2], b[3]];

/** A corner or an end that can be dragged, or moved with the arrow keys. */
function Point({ at, name, ground, chosen, onMove, onChoose, onRemove }: { at: Spot; name: string; ground: React.RefObject<HTMLDivElement | null>; chosen?: boolean; onMove(at: Spot): void; onChoose?(): void; onRemove?(): void }) {
  return (
    <button
      type="button"
      className={css.point}
      data-chosen={chosen || undefined}
      style={{ left: `${at[0]}%`, top: `${at[1]}%` }}
      aria-label={name}
      onFocus={onChoose}
      onKeyDown={(e) => {
        if (onRemove && removes(e)) return onRemove();
        const by = arrow(e);
        if (by) onMove([within(at[0] + by[0]), within(at[1] + by[1])]);
      }}
      onPointerDown={(e) => {
        onChoose?.();
        follow(e, ground.current!, onMove);
      }}
    />
  );
}

/** The corners of walls, one tap for each. */
export function Corners({ walls, chosen, pointName, onChoose, onChange }: { walls: { id: string; area: Spot[]; name: string }[]; chosen?: string; pointName(n: number): string; onChoose(id: string): void; onChange(id: string | undefined, area: Spot[]): void }) {
  const ground = useRef<HTMLDivElement>(null);
  const now = walls.find((w) => w.id === chosen);
  return (
    <div ref={ground} className={css.areas} data-taps onClick={(e) => e.target === ground.current && onChange(now?.id, [...(now?.area ?? []), spotOf(e, ground.current)])}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {walls.map((w) => (
          <g key={w.id} data-chosen={w.id === chosen || undefined}>
            <polygon points={w.area.map((s) => s.join()).join(" ")} />
            <polygon points={w.area.map((s) => s.join()).join(" ")} />
          </g>
        ))}
      </svg>
      {now?.area.map((s, i) => (
        <Point key={i} at={s} name={`${now.name}, ${pointName(i + 1)}`} ground={ground} onChoose={() => onChoose(now.id)} onMove={(at) => onChange(now.id, now.area.map((o, n) => (n === i ? at : o)))} onRemove={() => onChange(now.id, now.area.filter((_, n) => n !== i))} />
      ))}
    </div>
  );
}

/** Taps where the colour came on the wrong thing. A second tap on the same thing is not needed: a point can be moved or removed. */
export function Dots({ spots, area, name, onChange }: { spots: Spot[]; area: Spot[]; name(n: number): string; onChange(spots: Spot[]): void }) {
  const ground = useRef<HTMLDivElement>(null);
  return (
    <div ref={ground} className={css.areas} data-taps onClick={(e) => e.target === ground.current && onChange([...spots, spotOf(e, ground.current)])}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={area.map((s) => s.join()).join(" ")} />
        <polygon points={area.map((s) => s.join()).join(" ")} />
      </svg>
      {spots.map((s, i) => (
        <Point key={i} at={s} name={name(i + 1)} ground={ground} onMove={(at) => onChange(spots.map((o, n) => (n === i ? at : o)))} onRemove={() => onChange(spots.filter((_, n) => n !== i))} />
      ))}
    </div>
  );
}

/** Where words stand on the finished picture. */
export function Words({ texts, chosen, endName, onChoose, onChange, onRemove }: { texts: TextMark[]; chosen?: string; endName(n: number): string; onChoose(id: string): void; onChange(text: TextMark): void; onRemove(id: string): void }) {
  const ground = useRef<HTMLDivElement>(null);
  const now = texts.find((t) => t.id === chosen);
  return (
    <div ref={ground} className={css.areas} data-taps onClick={(e) => now && e.target === ground.current && onChange(moved(now, spotOf(e, ground.current)))}>
      {texts.map((t) =>
        (t.kind === "measure" && t.to ? ([t.at, t.to] as const) : ([t.at] as const)).map((at, i) => (
          <Point
            key={`${t.id}${i}`}
            at={at}
            chosen={t.id === chosen}
            name={t.kind === "measure" ? `${t.text}, ${endName(i + 1)}` : t.text}
            ground={ground}
            onChoose={() => onChoose(t.id)}
            onMove={(to) => onChange(i ? { ...t, to } : { ...t, at: to })}
            onRemove={() => onRemove(t.id)}
          />
        )),
      )}
    </div>
  );
}
/** A measure moves as a whole when the picture is tapped. */
const moved = (t: TextMark, at: Spot): TextMark => {
  if (t.kind !== "measure" || !t.to) return { ...t, at };
  const [dx, dy] = [t.to[0] - t.at[0], t.to[1] - t.at[1]];
  const from: Spot = [within(at[0] - dx / 2), within(at[1] - dy / 2)];
  return { ...t, at: from, to: [within(from[0] + dx), within(from[1] + dy)] };
};

/** What is kept of the picture. `ratio` is the width over the height of the box, both in percent, when it is to stay the same. */
export function Crop({ box, ratio, cornerName, onChange }: { box: Box; ratio?: number; cornerName(n: number): string; onChange(box: Box): void }) {
  const ground = useRef<HTMLDivElement>(null);
  const [x, y, w, h] = box;
  const pull = (n: number) => (to: Spot) => {
    const still = cornersOf(box)[(n + 2) % 4]!;
    const [right, down] = [n === 1 || n === 2, n >= 2];
    let wide = Math.max(10, right ? to[0] - still[0] : still[0] - to[0]);
    let tall = Math.max(10, down ? to[1] - still[1] : still[1] - to[1]);
    if (ratio) {
      const room = [right ? 100 - still[0] : still[0], down ? 100 - still[1] : still[1]] as const;
      wide = Math.min(Math.max(wide, tall * ratio), room[0], room[1] * ratio);
      tall = wide / ratio;
    }
    onChange([right ? still[0] : still[0] - wide, down ? still[1] : still[1] - tall, wide, tall]);
  };
  return (
    <div ref={ground} className={css.areas} data-draws>
      <div className={css.shade}>
        <div className={css.crop} style={placed(box)} onPointerDown={(e) => { const from = spotOf(e, ground.current!); follow(e, ground.current!, (at) => onChange([within(x + at[0] - from[0], 0, 100 - w), within(y + at[1] - from[1], 0, 100 - h), w, h])); }} />
      </div>
      {cornersOf(box).map((at, n) => (
        <Point key={n} at={at} name={cornerName(n + 1)} ground={ground} onMove={pull(n)} />
      ))}
    </div>
  );
}

/** Two pictures of the same size, one over the other, and a line to pull between them. */
export function Compare({ before, after, words }: { before: ReactNode; after: ReactNode; words: { before: string; after: string; slider: string } }) {
  const [at, setAt] = useState(50);
  return (
    <div className={css.compare} style={{ "--at": `${at}%` } as CSSProperties}>
      {after}
      <div className={css.compareBefore}>{before}</div>
      <span data-side="before" data-gone={at < 18 || undefined}>{words.before}</span>
      <span data-side="after" data-gone={at > 82 || undefined}>{words.after}</span>
      <input type="range" min={0} max={100} value={at} aria-label={words.slider} aria-valuetext={`${at} %`} onChange={(e) => setAt(Number(e.target.value))} />
    </div>
  );
}
