"use client";
import { useEffect, useRef } from "react";
import { records } from "@ljuset/domain";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import css from "./Head.module.css";

const TOOLS = ["pictures", "text", "regi", "film", "inlagg"] as const;
export type Tool = (typeof TOOLS)[number];

/** The top of every workshop: which home it is about, and the way straight to the next tool. */
export function Head({ homeId, here, title }: { homeId: string; here: Tool; title: string }) {
  const { library, href } = useStudio();
  const { locale } = useStudioWords();
  const { head: w } = workshopTexts(locale);
  const address = records(library).find((r) => r.stored.listing.id === homeId)?.stored.listing.address;
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = row.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    // Only when the tool in use would be out of sight. Otherwise the home's own name stays whole.
    if (nav && link && link.offsetLeft - nav.offsetLeft + link.offsetWidth > nav.clientWidth) nav.scrollLeft = link.offsetLeft - nav.offsetLeft - nav.clientWidth / 3;
  }, []);
  return (
    <div className={css.head}>
      <nav ref={row} aria-label={w.tools}>
        <a href={href(`hem-${homeId}`)} className={css.home}>
          {address}
        </a>
        {TOOLS.map((x) => (
          <a key={x} href={href(x === "pictures" ? `hem-${homeId}.pictures` : `${x}-${homeId}`)} aria-current={x === here ? "true" : undefined}>
            {w[x]}
          </a>
        ))}
      </nav>
      <h1 tabIndex={-1}>{title}</h1>
    </div>
  );
}
