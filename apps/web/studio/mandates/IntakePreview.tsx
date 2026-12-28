"use client";
import { cardsOf, draftOf } from "@ljuset/domain";
import { nearHome } from "@ljuset/domain/areas";
import { Presentation } from "@/client/selling/Presentation";
import { useStudio, useStudioWords } from "../context";
import { unsaved } from "../handed";
import { shownIntake, useOpenPortal } from "./shared";
import css from "../Studio.module.css";

/** The presentation exactly as the client sees it, with what Adam has written but not saved. */
export default function IntakePreview({ id }: { id: string }) {
  const { circle, gateway, href } = useStudio();
  const { m } = useStudioWords();
  const { portal, look } = useOpenPortal();
  const kept = circle.intakes.find((i) => i.id === id)!;
  const name = circle.people.find((p) => p.id === kept.personId)!.name;
  const intake = shownIntake(circle, kept, unsaved.get(id) ?? draftOf(kept), look);
  return (
    <>
      <header className={css.previewBar}>
        <p>{m.intake.showing(name)}</p>
        <a href={href(`intag-${id}`)} className={css.second}>
          {m.intake.back}
        </a>
      </header>
      <main id="innehall">
        <Presentation intake={intake} name={name} agent={portal.agent} example={cardsOf(portal).homes.find((h) => h.id === intake.example)} near={intake.position && nearHome(intake.position)} now={new Date().toISOString()} file={gateway.file} />
      </main>
    </>
  );
}
