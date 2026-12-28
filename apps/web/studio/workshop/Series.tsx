"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { isUntouched, records, same, tidy, type Light, type Recipe } from "@ljuset/domain";
import { develop, likeThis, lookOf, type Pixels } from "@ljuset/darkroom";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "../context";
import { Thumb } from "../Thumb";
import studio from "../Studio.module.css";
import css from "./Darkroom.module.css";
import { openStored, put, small } from "./pixels";

/** One style on the whole series. Each picture keeps everything else that has been done to it. */
export function Series({ homeId }: { homeId: string }) {
  const { library, drafts, develop: make, send, busy, href } = useStudio();
  const { locale } = useStudioWords();
  const { darkroom: w } = workshopTexts(locale);
  const record = records(library).find((r) => r.stored.listing.id === homeId);
  const edit = drafts.get(homeId)?.edit ?? record?.edit ?? { id: homeId };
  const photos = [...(record?.stored.listing.media ?? []), ...(edit.pictures ?? [])].filter((m) => m.kind === "photo" && library.media[m.id]);
  const recipeOf = (id: string): Recipe => library.versions[edit.versions?.[id] ?? ""]?.recipe ?? {};
  const [like, setLike] = useState(() => (edit.hero && photos.some((p) => p.id === edit.hero) ? edit.hero : photos[0]?.id));
  const [style, setStyle] = useState(true);
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<[number, number]>();
  const [said, setSaid] = useState("");
  const [open, setOpen] = useState<Record<string, Pixels>>({});
  const ids = photos.map((p) => p.id).join();
  useEffect(() => {
    let on = true;
    void (async () => {
      // One at a time, so that a phone can keep up.
      for (const id of ids.split(",").filter(Boolean)) {
        const pixels = await openStored(library.media[id]!, 420).catch(() => undefined);
        if (!on) return;
        if (pixels) setOpen((o) => ({ ...o, [id]: pixels }));
      }
    })();
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the pictures do not change while the page is open
  }, [ids]);

  const lights = useMemo(() => {
    const goalPixels = like ? open[like] : undefined;
    if (!goalPixels || !like) return {};
    const own = recipeOf(like).light;
    const goal = lookOf(own ? develop(goalPixels, { light: own }) : goalPixels);
    return Object.fromEntries(Object.entries(open).filter(([id]) => id !== like).map(([id, p]) => [id, tidy({ light: likeThis(p, style ? (own ?? {}) : {}, goal) }).light ?? {}])) as Record<string, Light>;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recipes come from the library
  }, [open, like, style, library]);
  const changes = Object.entries(lights).filter(([id, light]) => !same(light, tidy(recipeOf(id)).light ?? {}));
  const picked = changes.filter(([id]) => !left.has(id));

  async function save() {
    setSaid("");
    const made: Record<string, string | undefined> = {};
    for (const [i, [id, light]] of picked.entries()) {
      setProgress([i + 1, picked.length]);
      const recipe = tidy({ ...recipeOf(id), light });
      const version = isUntouched(recipe) ? undefined : await make({ of: id, recipe, title: edit.alt?.[id] ?? photos.find((p) => p.id === id)?.caption });
      if (!version && !isUntouched(recipe)) break;
      made[id] = version;
    }
    setProgress(undefined);
    const withAll = (versions: Record<string, string> = {}) => Object.fromEntries(Object.entries({ ...versions, ...made }).filter((x): x is [string, string] => !!x[1]));
    const draft = drafts.get(homeId);
    if (draft) drafts.set(homeId, { ...draft, edit: { ...draft.edit, versions: withAll(draft.edit.versions) } });
    if (Object.keys(made).length && (await send({ do: "edit", edit: { ...(record?.edit ?? { id: homeId }), versions: withAll(record?.edit?.versions) } }))) setSaid(w.seriesPage.done(Object.keys(made).length));
  }
  if (!record) return null;
  const all = Object.keys(open).length === photos.length;
  return (
    <>
      <p className={studio.up}>
        <a href={href(`hem-${homeId}.pictures`)} className="quiet">
          {w.back}
        </a>
      </p>
      <h1 tabIndex={-1}>{w.seriesPage.title}</h1>
      <p>{w.seriesPage.text}</p>
      <div className={css.like}>
        <h2 id="like">{w.seriesPage.like}</h2>
        <div className={css.strip} role="group" aria-labelledby="like">
          {photos.map((p, i) => (
            <button key={p.id} type="button" aria-pressed={p.id === like} aria-label={edit.alt?.[p.id] ?? p.caption ?? String(i + 1)} onClick={() => (setLike(p.id), setSaid(""))}>
              <Thumb id={edit.versions?.[p.id] ?? p.id} sizes="7.5rem" />
            </button>
          ))}
        </div>
        {like && recipeOf(like).light && (
          <label className={studio.check}>
            <input type="checkbox" checked={style} onChange={(e) => setStyle(e.target.checked)} />
            <span>{w.seriesPage.style}</span>
          </label>
        )}
      </div>
      <h2>{w.seriesPage.pick}</h2>
      {all && !changes.length && <p role="status">{said || w.seriesPage.none}</p>}
      <ul className={css.series} aria-busy={!all}>
        {changes.map(([id, light]) => {
          const name = edit.alt?.[id] ?? photos.find((p) => p.id === id)?.caption ?? "";
          return (
            <li key={id}>
              <Halves pixels={open[id]!} now={recipeOf(id)} light={light} />
              <label className={studio.check}>
                <input type="checkbox" checked={!left.has(id)} onChange={(e) => setLeft((l) => { const n = new Set(l); if (e.target.checked) n.delete(id); else n.add(id); return n; })} />
                <span>{name || w.title}</span>
              </label>
            </li>
          );
        })}
      </ul>
      {(picked.length > 0 || said) && (
        <div className={`${studio.bar} ${studio.wide}`}>
          <p role="status">{progress ? w.seriesPage.saving(...progress) : said}</p>
          <button type="button" className="action" disabled={busy || !!progress || !picked.length} onClick={() => void save()}>
            {w.seriesPage.save(picked.length)}
          </button>
        </div>
      )}
    </>
  );
}

/** The picture as it is on the left, and with the new tone on the right. */
function Halves({ pixels, now, light }: { pixels: Pixels; now: Recipe; light: Light }) {
  const before = useRef<HTMLCanvasElement>(null);
  const after = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([now, light]);
  useEffect(() => {
    const { texts: _t, made: _m, ...rest } = now;
    put(before.current!, develop(small(pixels, 420), rest));
    put(after.current!, develop(small(pixels, 420), { ...rest, light }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the recipe and the light
  }, [pixels, key]);
  return (
    <div className={css.pair} aria-hidden="true">
      <canvas ref={before} />
      <canvas ref={after} />
    </div>
  );
}
