import { useEffect, useMemo, useState } from "react";
import { routes } from "@/lib/routes";
import { useStudioWords } from "@/studio/context";
import { Studio } from "@/studio/Studio";
import css from "@/studio/Studio.module.css";
import { hashOf, isStudio, nameOf, parseHash, viewOf } from "./hash";
import { ADAM, type LinkPeople } from "./people";
import { isOwner, type Db } from "./store";
import { useWords } from "@/lib/words";

/** The Studio inside the test link. Whoever owns the link is let in without a key; nobody else can read its data. */
export default function StudioDoor({ db, people, page }: { db: Db | null | undefined; people?: LinkPeople; page: string }) {
  const { t } = useStudioWords();
  const { locale } = useWords();
  const [open, setOpen] = useState<boolean>();
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!db) return;
    let here = true;
    setFailed(false);
    isOwner(db).then(
      (yes) => here && setOpen(yes),
      () => here && setFailed(true),
    );
    return () => void (here = false);
  }, [db, tries]);
  // The Studio is Adam's own, so he stops borrowing a client's eyes when he steps into it.
  const staff = people?.who() === "staff";
  useEffect(() => {
    if (people && !staff && isStudio(parseHash(location.hash).page)) people.look(ADAM);
  }, [people, staff]);
  const gateway = useMemo(() => (staff ? people.studio() : undefined), [people, staff]);
  const href = useMemo(() => (view: string) => `${hashOf(locale === "en" ? "/en/studio" : "/studio")}${view ? `-${nameOf(view)}` : ""}`, [locale]);

  if (gateway && open) return <Studio gateway={gateway} view={viewOf(page)} href={href} here={routes.studio} />;
  return (
    <main id="innehall" className={css.door}>
      <h1>{t.title}</h1>
      {db === null || open === false ? (
        <p className="lead">{t.gate.ownerOnly}</p>
      ) : failed ? (
        <>
          <p className="lead">{t.errors.load}</p>
          <button type="button" className="action" onClick={() => setTries(tries + 1)}>
            {t.errors.again}
          </button>
        </>
      ) : (
        <p className="lead" role="status">
          {t.source.fetching}
        </p>
      )}
    </main>
  );
}
