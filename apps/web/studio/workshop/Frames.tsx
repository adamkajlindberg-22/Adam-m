"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LightPhase } from "@ljuset/domain";
import css from "./Frames.module.css";

export const SCREENS = { phone: { width: 390, height: 780 }, desktop: { width: 1440, height: 900 } } as const;
export type Screen = keyof typeof SCREENS;

/** Without a doctype the browser falls back to its oldest rules, where `.a` and `.A` are the same class. */
const EMPTY = "<!DOCTYPE html><html><head></head><body></body></html>";

/**
 * A real page of its own size, so everything that depends on the width of the screen is what it will be on a phone and on a
 * computer. It lives inside the Studio, and links in it lead nowhere.
 */
export function Frame({ screen, name, light, children }: { screen: Screen; name: string; light: LightPhase; children: ReactNode }) {
  const { width, height } = SCREENS[screen];
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement>();
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setScale(e!.contentRect.width / width));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, [width]);

  useEffect(() => {
    const at = frame.current!;
    let watch: MutationObserver | undefined;
    let filled: HTMLElement | undefined;
    const fill = () => {
      const page = at.contentDocument;
      if (page?.compatMode !== "CSS1Compat" || !page.body || page.body === filled) return;
      filled = page.body;
      page.documentElement.lang = document.documentElement.lang;
      const styles = () => {
        // A style that comes with a part of the portal that is fetched later has to reach the frame as well.
        for (const el of document.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]')) {
          if (kept.has(el)) continue;
          kept.add(el);
          const copy = page.importNode(el, true);
          if (el instanceof HTMLLinkElement) (copy as HTMLLinkElement).href = el.href;
          page.head.append(copy);
        }
      };
      const kept = new Set<Element>();
      styles();
      watch?.disconnect();
      watch = new MutationObserver(styles);
      watch.observe(document.head, { childList: true });
      setBody(page.body);
    };
    // The page may be there already, or come a moment later.
    fill();
    at.addEventListener("load", fill);
    return () => {
      at.removeEventListener("load", fill);
      watch?.disconnect();
    };
  }, []);
  useEffect(() => {
    if (body) body.ownerDocument.documentElement.dataset.light = light;
  }, [body, light]);

  return (
    <div ref={box} className={css.screen} data-screen={screen} style={{ aspectRatio: `${width} / ${height}` }}>
      <iframe ref={frame} title={name} srcDoc={EMPTY} style={{ width, height, transform: `scale(${scale})` }} />
      {body &&
        createPortal(
          <div
            onClickCapture={(e) => {
              const link = (e.target as Element).closest("a");
              if (!link) return;
              e.preventDefault();
              e.stopPropagation();
              const hash = link.getAttribute("href")?.split("#")[1];
              if (hash) body.ownerDocument.getElementById(hash)?.scrollIntoView({ behavior: "smooth" });
            }}
            onSubmitCapture={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {children}
          </div>,
          body,
        )}
    </div>
  );
}
