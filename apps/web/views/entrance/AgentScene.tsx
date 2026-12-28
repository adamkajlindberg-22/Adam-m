"use client";
import Link from "next/link";
import { Photo } from "@/components/Photo";
import type { AgentView } from "@ljuset/domain";
import { useWords } from "@/lib/words";
import css from "./AgentScene.module.css";

export const BOOLI_PROFILE = "https://www.booli.se/maklare/adam.lindberg";

export function AgentScene({ agent }: { agent: AgentView }) {
  const { say, routes } = useWords();
  return (
    <section className={css.scene}>
      {agent.portrait && <Photo picture={agent.portrait} sizes="(min-width: 48rem) 38vw, 100vw" className={css.portrait} />}
      <div className={css.text}>
        <h2>{agent.name}</h2>
        <p className="soft">
          {agent.title && agent.office ? say.agentPage.titleAt(agent.title, agent.office) : agent.title}
        </p>
        {agent.about[1] && <p className="lead">{agent.about[1]}</p>}
        <p className={css.links}>
          <Link href={routes.agent} className="quiet">
            {say.entrance.agent.more}
          </Link>
          <a href={BOOLI_PROFILE} className="quiet" target="_blank" rel="noopener noreferrer">
            {say.entrance.agent.reviews}
          </a>
        </p>
      </div>
    </section>
  );
}
