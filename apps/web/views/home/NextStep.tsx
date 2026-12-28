"use client";
import { useEffect, useState } from "react";
import { type AgentView, type Home, upcomingViewings } from "@ljuset/domain";
import { Icon } from "@/components/Icon";
import { jump } from "@/lib/jump";
import { chooseKind } from "@/lib/lead-kind";
import { useWords } from "@/lib/words";
import css from "./NextStep.module.css";

/** What comes next for a visitor who likes the home: a time to see it when there is one, otherwise a word to Adam. */
export function ToViewing({ home, now, className }: { home: Home; now: string; className?: string }) {
  const { say } = useWords();
  const booked = upcomingViewings(home, new Date(now)).length > 0;
  return (
    <a
      href="#visning"
      className={`action ${className ?? ""}`}
      onClick={(e) => {
        chooseKind("viewing");
        jump(e, "visning");
      }}
    >
      {booked ? say.home.viewing.see : say.form.kinds.viewing}
    </a>
  );
}

/** On a phone the next step is always under the thumb, from below the first picture until the viewing itself is on the screen. */
export function NextStep({ home, agent, now }: { home: Home; agent?: AgentView; now: string }) {
  const { say, format } = useWords();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const facts = document.getElementById("fakta");
    const viewing = document.getElementById("visning");
    if (!facts || !viewing) return;
    let below = false;
    let there = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        // What has been passed counts as well as what is on the screen.
        const reached = e.isIntersecting || e.boundingClientRect.top < 0;
        if (e.target === facts) below = reached;
        else there = reached;
      }
      setShown(below && !there);
    }, { rootMargin: "0px 0px -30% 0px" });
    io.observe(facts);
    io.observe(viewing);
    return () => io.disconnect();
  }, []);
  return (
    <div className={css.bar} data-shown={shown || undefined} inert={!shown}>
      <p>
        <strong lang="sv">{home.address}</strong>
        <span>{home.price ? format.money(home.price) : say.status[home.status]}</span>
      </p>
      {agent?.phone && (
        <a href={`tel:${agent.phone.replace(/[^\d+]/g, "")}`} className={css.call} aria-label={say.home.viewing.callAdam}>
          <Icon name="phone" />
        </a>
      )}
      <ToViewing home={home} now={now} className={css.go} />
    </div>
  );
}
