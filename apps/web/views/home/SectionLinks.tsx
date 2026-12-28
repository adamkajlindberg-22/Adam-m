"use client";
import { useEffect, useRef, useState } from "react";
import { jump } from "@/lib/jump";
import { useWords } from "@/lib/words";
import css from "./SectionLinks.module.css";

export function SectionLinks({ sections }: { sections: { id: string; label: string }[] }) {
  const { say } = useWords();
  const [at, setAt] = useState<string>();
  useEffect(() => {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setAt(e.target.id)), { rootMargin: "-30% 0px -69% 0px" });
    for (const s of sections) {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [sections]);
  // Where the reader is stays in sight, also when the row is wider than the phone.
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = row.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !link || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: link.offsetLeft - nav.offsetLeft - nav.clientWidth / 3, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [at]);
  return (
    <nav ref={row} className={css.links} aria-label={say.nav.onPage}>
      {sections.map((s) => (
        <a key={s.id} href={`#${s.id}`} aria-current={at === s.id ? "true" : undefined} onClick={(e) => jump(e, s.id)}>
          {s.label}
        </a>
      ))}
    </nav>
  );
}
