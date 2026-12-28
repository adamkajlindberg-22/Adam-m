"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const REDUCE = "(prefers-reduced-motion: reduce)";
export const useReducedMotion = () =>
  useSyncExternalStore(
    (l) => {
      const q = matchMedia(REDUCE);
      q.addEventListener("change", l);
      return () => q.removeEventListener("change", l);
    },
    () => matchMedia(REDUCE).matches,
    () => true,
  );

/**
 * Calls back with 0 to 1 while a tall section passes a sticky screen. It only reads the scroll
 * position, so the visitor always sets the pace.
 */
export function useSectionProgress(ref: RefObject<HTMLElement | null>, active: boolean, onProgress: (p: number) => void) {
  const callback = useRef(onProgress);
  useEffect(() => {
    callback.current = onProgress;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    let frame = 0;
    const run = () => {
      frame = 0;
      const box = el.getBoundingClientRect();
      const travel = box.height - innerHeight;
      callback.current(travel > 0 ? Math.min(1, Math.max(0, -box.top / travel)) : 1);
    };
    const ask = () => (frame ||= requestAnimationFrame(run));
    const near = new IntersectionObserver(
      ([entry]) => {
        if (entry!.isIntersecting) {
          addEventListener("scroll", ask, { passive: true });
          ask();
        } else removeEventListener("scroll", ask);
      },
      { rootMargin: "20% 0px" },
    );
    near.observe(el);
    addEventListener("resize", ask);
    run();
    return () => {
      near.disconnect();
      removeEventListener("scroll", ask);
      removeEventListener("resize", ask);
      cancelAnimationFrame(frame);
    };
  }, [ref, active]);
}

/** True once the element has come near the screen. Heavy things wait for it. */
export function useNear(ref: RefObject<Element | null>, margin = "600px") {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(([e]) => e!.isIntersecting && setNear(true), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, margin, near]);
  return near;
}

/** Index of the last child whose top has passed the middle of the screen. */
export function useMiddle(refs: RefObject<(HTMLElement | null)[]>, count: number) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const above = new Set<Element>();
    const els = refs.current.slice(0, count);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) e.isIntersecting ? above.add(e.target) : above.delete(e.target);
        setIndex(Math.max(0, els.findLastIndex((el) => el && above.has(el))));
      },
      // Everything above the middle counts, however far up, so a jump down the page lands right too.
      { rootMargin: "1000000px 0px -50% 0px" },
    );
    for (const el of els) if (el) io.observe(el);
    return () => io.disconnect();
  }, [refs, count]);
  return index;
}

const never = () => () => {};
/** False on the server and until the page has woken up. For what only the browser knows, such as its own address. */
export const useAwake = () => useSyncExternalStore(never, () => true, () => false);

/** A tick that is saved as it is made. It shows at once, and goes back if it could not be saved. */
export function useTick(on: boolean, save: (on: boolean) => Promise<unknown> | void): [boolean, (on: boolean) => void] {
  const [wanted, setWanted] = useState<boolean>();
  const put = (next: boolean) => {
    const saving = save(next);
    if (!saving) return;
    setWanted(next);
    void saving.finally(() => setWanted(undefined));
  };
  return [wanted ?? on, put];
}
