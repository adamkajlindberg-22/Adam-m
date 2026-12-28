import { peopleTexts } from "@ljuset/i18n/people";
import { useWords } from "@/lib/words";
import { ADAM, VISITOR, type LinkPeople, type Seen } from "./people";
import css from "./Strip.module.css";

const words = {
  sv: { label: "Du ser portalen som", me: "Dig själv", visitor: "Besökare utan nyckel" },
  en: { label: "You see the portal as", me: "Yourself", visitor: "A visitor without a key" },
};

/** Only in the test link, and only for its owner: Adam sees every page through a client's eyes. */
export function Strip({ people, seen }: { people: LinkPeople; seen: Seen }) {
  const { locale } = useWords();
  const t = words[locale];
  const roles = peopleTexts(locale).roles;
  const others = seen.circle.people.filter((p) => !p.roles.includes("owner") && p.state === "active");
  return (
    <div className={css.strip}>
      <label htmlFor="strip">{t.label}</label>
      <select id="strip" value={seen.view} onChange={(e) => people.look(e.target.value)}>
        <option value={ADAM}>{t.me}</option>
        <option value={VISITOR}>{t.visitor}</option>
        {others.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}, {roles[p.roles[0]!].toLowerCase()}
          </option>
        ))}
      </select>
    </div>
  );
}
