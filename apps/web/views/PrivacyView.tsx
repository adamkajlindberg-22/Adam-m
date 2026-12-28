"use client";
import type { AgentView } from "@ljuset/domain";
import { privacyTexts } from "@ljuset/i18n/privacy";
import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { routes as base } from "@/lib/routes";
import { useWords } from "@/lib/words";
import css from "./PrivacyView.module.css";

/** What the portal does with what it is told, in the same words as in the app. */
export function PrivacyView({ agent, syncedAt }: { agent?: AgentView; syncedAt?: string }) {
  const { locale } = useWords();
  const p = privacyTexts(locale);
  return (
    <>
      <Header here={base.privacy} />
      <main id="innehall" className={css.page}>
        <h1>{p.title}</h1>
        <p className={css.draft}>{p.draft}</p>
        {p.parts.map((part) => (
          <section key={part.title}>
            <h2>{part.title}</h2>
            {part.text.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </section>
        ))}
      </main>
      <Footer agent={agent} syncedAt={syncedAt} />
    </>
  );
}
