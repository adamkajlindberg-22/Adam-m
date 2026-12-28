"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { encode } from "uqr";
import { upcomingViewings, versionInUse, type Picture } from "@ljuset/domain";
import { captionOf, checkText, groundOf, headlines } from "@ljuset/domain/texts";
import { sheetOf, zip } from "@ljuset/darkroom";
import { texts, type Locale } from "@ljuset/i18n";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { Icon } from "@/components/Icon";
import { srcOf } from "@/lib/src";
import { useStudio, useStudioWords } from "../context";
import { previewed } from "../previewed";
import { Thumb } from "../Thumb";
import { useDraft } from "../useDraft";
import studio from "../Studio.module.css";
import { Choice, Slider } from "./controls";
import { Pick } from "./Director";
import { Head } from "./Head";
import { drawPost, postLetters, POSTS, type Page, type Post, type PostFormat, type PostLook, type Shown } from "./posts/draw";
import css from "./Posts.module.css";

interface PostWork {
  format: PostFormat;
  look: PostLook;
  locale: Locale;
  /** The viewing the post is about, or nothing when it is about the home as such. */
  viewing?: string;
  pictures: string[];
  /** Where the crop lies, 0 to 100, for the pictures that Adam has moved. */
  at: Record<string, number>;
  /** What Adam has written himself instead of the draft. */
  text: Partial<Record<Locale, string>>;
}
/** Nothing here is kept in the portal, so it stays while Adam looks at something else in the Studio. */
const atWork = new Map<string, PostWork>();
/** Instagram takes twenty, but nobody swipes that far. */
const MOST = 9;

const plain = (t: string) => t.toLowerCase().replace(/[åä]/g, "a").replace(/ö/g, "o").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const isLong = (f: PostFormat) => f === "feed" || f === "story";

/** Ready pictures and words for Instagram, Facebook and the window, made of what the portal knows about the home. */
export function Posts({ id }: { id: string }) {
  const { library, href, gateway } = useStudio();
  const { locale, t } = useStudioWords();
  const { posts: w, director: d } = workshopTexts(locale);
  const { record, draft } = useDraft(id);
  const { edit } = draft;
  const media = useMemo(() => [...(record?.stored.listing.media ?? []), ...(edit.pictures ?? [])].filter((m) => m.kind === "photo" && library.media[m.id]).map((m) => m.id), [record, edit.pictures, library.media]);
  const [work, setWork] = useState<PostWork>(() => {
    const rooms = (edit.rooms ?? []).flatMap((r) => r.media.slice(0, 1));
    const first = edit.hero ?? media[0];
    return atWork.get(id) ?? { format: "feed", look: "full", locale: "sv", pictures: [...new Set([first, ...rooms].filter((m): m is string => !!m && media.includes(m)))].slice(0, 6), at: {}, text: {} };
  });
  const change = (next: Partial<PostWork>) =>
    setWork((was) => {
      const all = { ...was, ...next };
      atWork.set(id, all);
      return all;
    });
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const words = useId();

  // The home as a visitor would see it, in the language of the post, with every picture where it can be found.
  const portal = useMemo(
    () => previewed(library, id, { ...draft, edit: { ...edit, direction: { ...edit.direction, shots: media.slice(0, 60).map((m) => ({ media: m, move: "still" as const })) } } }, work.locale),
    [library, id, draft, edit, media, work.locale],
  );
  const home = portal.homes[0];
  const pictures = useMemo(() => new Map<string, Picture>(home ? [home.hero, ...home.walk.flatMap((r) => r.pictures), ...home.surroundings, ...(home.shots ?? []).map((s) => s.picture)].map((p) => [p.id, p]) : []), [home]);
  const ground = useMemo(() => record && groundOf(library, record, edit, {}, new Date().getFullYear()), [library, record, edit]);
  const [now] = useState(() => new Date());
  const ahead = home ? upcomingViewings(home, now) : [];
  const about = ahead.find((v) => v.id === work.viewing);

  const post = useMemo((): Post | undefined => {
    if (!home) return undefined;
    const { say, format } = texts(work.locale);
    const f = say.facts;
    const facts: ([string, string] | undefined | false | 0 | "")[] = [
      home.price && home.status !== "sold" && [f.price, format.money(home.price)],
      home.monthlyFee && home.status !== "sold" && [f.fee, format.perMonth(home.monthlyFee)],
      home.livingArea && [f.area, `${format.decimal(home.livingArea)} m²`],
      home.roomCount && [f.rooms, format.decimal(home.roomCount)],
      home.floor !== undefined && [f.floor, String(f.floorOf(home.floor, home.floors))],
      home.builtYear && [f.built, String(home.builtYear)],
      home.energyClass && [f.energy, home.energyClass],
    ];
    const url = record?.state === "open" ? gateway.homeUrl(home.slug, work.locale) : undefined;
    return {
      format: work.format,
      look: work.look,
      opening: about ? `${say.home.sections.viewing} ${say.home.viewing.time(format.day(new Date(about.start)), format.time(new Date(about.start)), about.end && format.time(new Date(about.end)))}` : say.status[home.status],
      address: home.address,
      place: [...new Set([home.area, home.city ?? home.municipality])].filter(Boolean).join(", "),
      brief: [home.roomCount && f.roomCount(format.decimal(home.roomCount)), home.livingArea && `${format.decimal(home.livingArea)} m²`, home.price && home.status !== "sold" && format.money(home.price)].filter((x): x is string => !!x),
      facts: facts.filter((x): x is [string, string] => !!x),
      signed: [portal.agent?.name, portal.agent?.office && `Mäklarringen ${portal.agent.office}`, portal.agent?.phone].filter((x): x is string => !!x),
      see: workshopTexts(work.locale).posts.see,
      code: url ? encode(url, { ecc: "M", border: 2 }).data : undefined,
    };
  }, [home, portal.agent, work.locale, work.format, work.look, about, record, gateway]);

  const chosen = work.pictures.filter((m) => pictures.has(m));
  const pages = useMemo((): { page: Page; media?: string }[] => {
    const room = (m: string) => home?.walk.find((r) => r.pictures.some((p) => p.id === m))?.label;
    const [first, ...rest] = chosen;
    const cover = { page: { kind: "cover" } as Page, media: first };
    return isLong(work.format) ? [cover, ...rest.map((m) => ({ page: { kind: "picture", name: room(m) } as Page, media: m })), { page: { kind: "facts" } as Page }] : [cover];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the names are the pictures
  }, [chosen.join(), work.format, home]);
  const at = Math.min(page, pages.length - 1);
  const current = pages[at]!;

  const caption = useMemo(() => {
    if (!ground || !post || !home) return "";
    const line = headlines(ground)[0];
    return captionOf(ground.home, work.locale, { opening: post.opening, headline: home.headline ?? line?.[work.locale], url: record?.state === "open" ? gateway.homeUrl(home.slug, work.locale) : undefined, signed: [post.signed.slice(0, 2).join(", "), ...post.signed.slice(2)] });
  }, [ground, post, home, work.locale, record, gateway]);
  const text = work.text[work.locale] ?? caption;
  // The draft builds on facts. What Adam writes himself is held against them, like every other text.
  const doubtful = useMemo(() => {
    if (!ground || work.locale !== "sv") return [];
    const drafted = new Set(caption.split("\n"));
    const own = text.split("\n").filter((l) => !drafted.has(l) && !/^#|https?:/.test(l)).concat(home?.headline && text.includes(home.headline) ? [home.headline] : []);
    return checkText(own.join("\n"), ground, edit.vouched).filter((c) => c.state === "open" || c.state === "against").map((c) => c.sentence);
  }, [ground, work.locale, caption, text, home, edit.vouched]);

  if (!record) return null;
  const name = (m: string) => edit.alt?.[m] ?? pictures.get(m)?.caption ?? "";
  const shownAs = (m: string) => versionInUse(library, edit.versions, m)?.id ?? m;
  return (
    <>
      <Head homeId={id} here="inlagg" title={w.title} />
      {!post ? (
        <p>{t.homes.noPicture}</p>
      ) : (
        <div className={css.room} data-format={work.format}>
          <div className={css.stage}>
            <Canvas post={post} page={current.page} picture={current.media ? pictures.get(current.media) : undefined} at={work.at[current.media ?? ""] ?? 50} name={w.pageOf(at + 1, pages.length)} onMove={(v) => current.media && change({ at: { ...work.at, [current.media]: v } })} />
            {pages.length > 1 && (
              <div className={css.pages}>
                <button type="button" disabled={at === 0} aria-label={w.previous} onClick={() => setPage(at - 1)}>
                  <Icon name="left" />
                </button>
                <p aria-live="polite">{w.pageOf(at + 1, pages.length)}</p>
                <button type="button" disabled={at === pages.length - 1} aria-label={w.next} onClick={() => setPage(at + 1)}>
                  <Icon name="right" />
                </button>
              </div>
            )}
            {current.media && <Slider name={w.crop} min={0} max={100} unit=" %" value={Math.round(work.at[current.media] ?? 50)} onChange={(v) => change({ at: { ...work.at, [current.media!]: v } })} />}
          </div>
          <div className={css.side}>
            <section>
              <h2>{w.format}</h2>
              <Choice name={w.format} options={(["feed", "story", "wide", "sheet"] as const).map((f) => [f, w.formats[f]] as const)} value={work.format} onChange={(format) => (change({ format }), setPage(0))} />
              <p className="soft">{w.hints[work.format]}</p>
            </section>
            <section>
              <h2>{w.look}</h2>
              <Choice name={w.look} options={(["full", "light", "dark"] as const).map((l) => [l, work.format === "sheet" ? w.sheetLooks[l] : w.looks[l]] as const)} value={work.look} onChange={(look) => change({ look })} />
              <Choice name={w.language} options={[["sv", "Svenska"], ["en", "English"]]} value={work.locale} onChange={(l) => change({ locale: l })} />
              {ahead.length > 0 && (
                <div className={studio.field}>
                  <label htmlFor={words}>{w.about}</label>
                  <select id={words} value={about?.id ?? ""} onChange={(e) => change({ viewing: e.target.value || undefined })}>
                    <option value="">{w.aboutHome}</option>
                    {ahead.map((v) => (
                      <option key={v.id} value={v.id}>
                        {w.aboutViewing(texts(locale).format.day(new Date(v.start)), texts(locale).format.time(new Date(v.start)))}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </section>
            <section>
              <h2>{w.pictures}</h2>
              <p className="soft">{isLong(work.format) ? w.order : w.first}</p>
              <ol className={css.chosen}>
                {chosen.map((m, i) => (
                  <li key={m}>
                    <button type="button" aria-pressed={current.media === m} aria-label={w.show(name(m))} onClick={() => setPage(isLong(work.format) ? i : 0)}>
                      <Thumb id={shownAs(m)} sizes="6rem" />
                    </button>
                    <span>
                      <button type="button" disabled={i === 0} aria-label={d.order.up(name(m))} onClick={() => (change({ pictures: chosen.map((x, j) => (j === i - 1 ? m : j === i ? chosen[i - 1]! : x)) }), setPage(i - 1))}>
                        <Icon name="left" />
                      </button>
                      <button type="button" disabled={chosen.length === 1} aria-label={d.film.remove(name(m))} onClick={() => change({ pictures: chosen.filter((x) => x !== m) })}>
                        <Icon name="close" />
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
              <button type="button" className={studio.second} aria-expanded={adding} onClick={() => setAdding(!adding)}>
                {adding ? w.addDone : w.add}
              </button>
              {adding && <Pick media={media.filter((m) => pictures.has(m))} chosen={chosen} name={name} shownAs={shownAs} onPick={(m) => (chosen.includes(m) ? chosen.length > 1 && change({ pictures: chosen.filter((x) => x !== m) }) : change({ pictures: [...chosen, m].slice(-MOST) }))} />}
            </section>
            {work.format !== "sheet" && (
              <section>
                <h2>{w.text}</h2>
                <div className={studio.field}>
                  <label htmlFor={`${words}-text`}>{w.textHint}</label>
                  <textarea id={`${words}-text`} lang={work.locale} value={text} onChange={(e) => change({ text: { ...work.text, [work.locale]: e.target.value } })} />
                </div>
                {doubtful.length > 0 && (
                  <div className={css.doubt}>
                    <p>{w.doubt}</p>
                    <ul>
                      {doubtful.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className={studio.choices}>
                  <Copy text={text} />
                  {work.text[work.locale] !== undefined && (
                    <button type="button" className={studio.small} onClick={() => change({ text: { ...work.text, [work.locale]: undefined } })}>
                      {w.redraft}
                    </button>
                  )}
                </p>
              </section>
            )}
            <Take post={post} pages={pages} at={at} pictures={pictures} crops={work.at} text={text} />
          </div>
        </div>
      )}
    </>
  );
}

function Copy({ text }: { text: string }) {
  const { locale } = useStudioWords();
  const { posts: w } = workshopTexts(locale);
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={studio.second} onClick={() => navigator.clipboard?.writeText(text).then(() => (setCopied(true), setTimeout(() => setCopied(false), 2500)), () => {})}>
      <span aria-live="polite">{copied ? w.copied : w.copy}</span>
    </button>
  );
}

const opened = new Map<string, Promise<HTMLImageElement>>();
/** A picture as large as the post needs it. The same is not fetched twice. */
function open(p: Picture, width: number): Promise<HTMLImageElement> {
  const src = srcOf(p, width);
  const known = opened.get(src);
  if (known) return known;
  const coming = (async () => {
    const image = new Image();
    image.decoding = "async";
    image.src = src;
    await image.decode();
    return image;
  })();
  opened.set(src, coming);
  coming.catch(() => opened.delete(src));
  return coming;
}
/** The label in the file stands at its foot. It is cut away and written anew, so that no crop can take it. */
async function shownOf(p: Picture | undefined, at: number, width: number): Promise<Shown | undefined> {
  if (!p) return undefined;
  const image = await open(p, width);
  const { altered, alteredByAi } = texts("sv").say.home.walk;
  return { image, width: image.naturalWidth, height: Math.round(image.naturalHeight * (1 - (p.mark?.[1] ?? 0) / 100)), at, label: p.altered?.what?.trim() ? `${p.altered.ai ? alteredByAi : altered}: ${p.altered.what}` : undefined };
}

/** The page as it will be. It can be dragged to choose what the crop shows. */
function Canvas({ post, page, picture, at, name, onMove }: { post: Post; page: Page; picture?: Picture; at: number; name: string; onMove(at: number): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const { t } = useStudioWords();
  const { width, height } = POSTS[post.format];
  const held = useRef<{ x: number; y: number; at: number }>(undefined);
  useEffect(() => {
    let on = true;
    void (async () => {
      const [shown] = await Promise.all([shownOf(picture, at, post.format === "sheet" ? 1600 : 1200), postLetters()]);
      const pen = on && canvas.current?.getContext("2d");
      if (!pen) return;
      drawPost(pen, post, page, shown);
      canvas.current!.dataset.ready = String(Date.now());
      setFailed(false);
    })().catch(() => on && setFailed(true));
    return () => void (on = false);
  }, [post, page, picture, at]);
  return (
    <>
      <canvas
        key={post.format}
        ref={canvas}
        width={width}
        height={height}
        role="img"
        aria-label={name}
        className={css.canvas}
        data-movable={!!picture || undefined}
        style={{ "--ratio": width / height } as React.CSSProperties}
        onPointerDown={(e) => {
          if (!picture) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          held.current = { x: e.clientX, y: e.clientY, at };
        }}
        onPointerMove={(e) => {
          if (!held.current || !picture) return;
          const box = e.currentTarget.getBoundingClientRect();
          // A wide picture is moved sideways, a tall one up and down.
          const sideways = picture.width / picture.height > width / height;
          const by = sideways ? (held.current.x - e.clientX) / box.width : (held.current.y - e.clientY) / box.height;
          onMove(Math.min(100, Math.max(0, held.current.at + by * 100)));
        }}
        onPointerUp={() => (held.current = undefined)}
        onPointerCancel={() => (held.current = undefined)}
      />
      {failed && <p role="alert">{t.errors.load}</p>}
    </>
  );
}

function Take({ post, pages, at, pictures, crops, text }: { post: Post; pages: { page: Page; media?: string }[]; at: number; pictures: Map<string, Picture>; crops: Record<string, number>; text: string }) {
  const { locale } = useStudioWords();
  const { posts: w } = workshopTexts(locale);
  const [state, setState] = useState<"" | "busy" | "done" | "failed">("");
  const title = plain(`${post.address} ${w.formats[post.format]}`);
  const sheet = post.format === "sheet";

  /** Drawn from the largest file there is. */
  async function draw(i: number): Promise<Blob> {
    const { page, media } = pages[i]!;
    const canvas = Object.assign(document.createElement("canvas"), POSTS[post.format]);
    const [shown] = await Promise.all([shownOf(media ? pictures.get(media) : undefined, crops[media ?? ""] ?? 50, 4000), postLetters()]);
    drawPost(canvas.getContext("2d")!, post, page, shown);
    return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("canvas"))), "image/jpeg", 0.92));
  }
  const save = (blob: Blob, name: string) => {
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  };
  const run = (work: () => Promise<void>) => () => {
    setState("busy");
    void work().then(() => setState("done"), (e) => setState((e as Error)?.name === "AbortError" ? "" : "failed"));
  };
  const all = () => Promise.all(pages.map((_, i) => draw(i)));
  const nameOf = (i: number) => `${title}${pages.length > 1 ? `-${i + 1}` : ""}.jpg`;
  // On a phone the pictures can go straight into Instagram, without lying among the downloads.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(!sheet && matchMedia("(pointer: coarse)").matches && !!navigator.canShare?.({ files: [new File([""], "x.jpg", { type: "image/jpeg" })] })), [sheet]);

  return (
    <section className={css.take}>
      <h2>{w.take}</h2>
      <p className={studio.choices}>
        {canShare && (
          <button
            type="button"
            className="action"
            disabled={state === "busy"}
            onClick={run(async () => {
              const files = (await all()).map((b, i) => new File([b], nameOf(i), { type: "image/jpeg" }));
              await navigator.share({ files, text });
            })}
          >
            {w.share}
          </button>
        )}
        {sheet ? (
          <button type="button" className="action" disabled={state === "busy"} onClick={run(async () => save(new Blob([sheetOf(new Uint8Array(await (await draw(0)).arrayBuffer()), POSTS.sheet.width, POSTS.sheet.height, post.address) as Uint8Array<ArrayBuffer>], { type: "application/pdf" }), `${title}.pdf`))}>
            {w.pdf}
          </button>
        ) : (
          pages.length > 1 && (
            <button
              type="button"
              className={canShare ? studio.second : "action"}
              disabled={state === "busy"}
              onClick={run(async () => {
                const files = await Promise.all((await all()).map(async (b, i) => ({ name: nameOf(i), bytes: new Uint8Array(await b.arrayBuffer()) })));
                save(new Blob([zip([...files, { name: "text.txt", bytes: new TextEncoder().encode(text) }]) as Uint8Array<ArrayBuffer>], { type: "application/zip" }), `${title}.zip`);
              })}
            >
              {w.all(pages.length)}
            </button>
          )
        )}
        <button type="button" className={pages.length === 1 && !sheet && !canShare ? "action" : studio.second} disabled={state === "busy"} onClick={run(async () => save(await draw(at), nameOf(at)))}>
          {pages.length > 1 ? w.one : w.picture}
        </button>
      </p>
      <p role={state === "failed" ? "alert" : "status"} className={state === "failed" ? studio.error : "soft"}>
        {state === "busy" ? w.making : state === "done" ? w.made : state === "failed" ? w.failed : w.nothing}
      </p>
    </section>
  );
}
