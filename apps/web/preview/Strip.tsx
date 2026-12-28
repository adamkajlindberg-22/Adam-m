import { isStaff } from "@ljuset/domain";
import { peopleTexts } from "@ljuset/i18n/people";
import { useWords } from "@/lib/words";
import { hashOf, isStudio, parseHash } from "./hash";
import { ADAM, VISITOR, type LinkPeople, type Seen } from "./people";
import css from "./Strip.module.css";

const words = {
  sv: { label: "Du ser portalen som", back: "Översikt", me: "Dig själv", visitor: "Besökare utan nyckel" },
  en: { label: "You see the portal as", back: "Overview", me: "Yourself", visitor: "A visitor without a key" },
};

/** Only in the test link, and only for its owner: Adam sees every page through a client's eyes. */
export function Strip({ people, seen }: { people: LinkPeople; seen: Seen }) {
  const { locale, routes } = useWords();
  const t = words[locale];
  const roles = peopleTexts(locale).roles;
  const others = seen.circle.people.filter((p) => !p.roles.includes("owner") && p.state === "active");
  const borrow = (view: string) => {
    const person = seen.circle.people.find((p) => p.id === view);
    // The Studio is not a client's to stand in, so their own first page opens instead.
    if (view !== ADAM && !isStaff(person) && isStudio(parseHash(location.hash).page)) location.hash = hashOf(person ? routes.room : routes.start);
    people.look(view);
  };
  return (
    <div className={css.strip}>
      {window.TRY_AT && <a href={window.TRY_AT}>{t.back}</a>}
      <label htmlFor="strip">{t.label}</label>
      <select id="strip" value={seen.view} onChange={(e) => borrow(e.target.value)}>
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
