"use client";
import { LeadForm } from "@/components/LeadForm";
import { useWords } from "@/lib/words";
import css from "./KeyScene.module.css";

export const BOOKING_URL = "https://bookings.cloud.microsoft/book/Vrderingmedmklaren1@maklarringen.se/s/HVyMI_vCPkmdFfa1AUuZZQ2?ismsaljsauthenabled";

/** The entrance goes dark and the form is what is lit. */
export function KeyScene() {
  const { say } = useWords();
  return (
    <section id="nyckeln" className={css.scene} data-light="night">
      <div className={css.words}>
        <h2>{say.entrance.key.title}</h2>
        <p className="lead soft">{say.entrance.key.text}</p>
      </div>
      <div className={css.form}>
        <LeadForm kinds={["access", "valuation"]} calendarUrl={BOOKING_URL} />
      </div>
    </section>
  );
}
