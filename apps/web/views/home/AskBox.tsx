"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { Home } from "@ljuset/domain";
import { knowledgeTexts } from "@ljuset/i18n/knowledge";
import client from "@/client/Client.module.css";
import { askAbout } from "@/lib/ask-store";
import { useWords } from "@/lib/words";
import { Suggestions } from "../ask/Answer";
import home from "../HomeView.module.css";
import css from "../ask/Ask.module.css";

/** A question asked while standing in the home. It is answered on the page for questions, where the talk is kept. */
export function AskBox({ home: h }: { home: Pick<Home, "id" | "address"> }) {
  const { locale, routes } = useWords();
  const k = knowledgeTexts(locale).ask;
  const router = useRouter();
  const id = useId();
  const [text, setText] = useState("");
  const go = (question: string) => {
    askAbout({ here: h.id, ...(question.trim() ? { question: question.trim() } : {}) });
    router.push(routes.ask);
  };
  return (
    <section id="fraga" className={home.section}>
      <h2>{k.home.title}</h2>
      <div className={css.box}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(text);
          }}
        >
          <div className={client.field}>
            <label htmlFor={id}>{k.label}</label>
            <input id={id} maxLength={1000} autoComplete="off" value={text} placeholder={k.hint} onChange={(e) => setText(e.target.value)} />
          </div>
          <button type="submit" className="action">
            {k.send}
          </button>
        </form>
        <p className="soft">{k.home.textSources}</p>
        <Suggestions questions={k.starters(h.address)} onAsk={go} label={k.start} />
      </div>
    </section>
  );
}
