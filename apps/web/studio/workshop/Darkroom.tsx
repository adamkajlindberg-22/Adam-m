"use client";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  isUntouched, labelOf, LIGHT_KEYS, refusalOf, joinLabels, records, same, sellersOf, stepsIn, tidy, versionInUse, versionsOf,
  type Box, type HiddenKind, type Light, type ListingOverride, type Made, type ModelTool, type PictureVersion, type Recipe, type Shape, type Spot, type TextMark,
} from "@ljuset/domain";
import { autoLight, autoShape, develop, labelText, lensOf, LOOKS, skyOf, styled, type LookName, type Pixels } from "@ljuset/darkroom";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { Compare } from "@/components/Compare";
import { Icon } from "@/components/Icon";
import { useStudio, useStudioWords } from "../context";
import { Thumb } from "../Thumb";
import studio from "../Studio.module.css";
import { Choice, Slider } from "./controls";
import { boxAround, boxAt, Boxes, Corners, cornersOf, Crop, Dots, Words } from "./areas";
import { lettersReady, put, quickly, readPixels, small, useNegative } from "./pixels";
import css from "./Darkroom.module.css";
import { Head } from "./Head";

type Tool = "light" | "shape" | "hide" | "furnish" | "change" | "dusk" | "texts" | "versions";
const TOOLS: Tool[] = ["light", "shape", "hide", "furnish", "change", "dusk", "texts", "versions"];
/** Work on these is done on the whole picture as the camera saw it, so places are always places in the original. */
const ON_ORIGINAL = new Set<Tool>(["hide", "furnish", "change", "dusk"]);
export interface Work {
  past: Recipe[];
  at: number;
}
const newName = () => crypto.randomUUID().slice(0, 8);
export const WALLS = { linen: "#d9cfbf", clay: "#b98a72", sage: "#93a08a", sky: "#c3d0d6", ink: "#2f4a5c", ochre: "#c79a6b" } as const;

/** Everything that has been done to one picture while the Studio is open. A slider that is pulled is one step, not a hundred. */
function useWork(key: string, start: Recipe) {
  const { work } = useStudio();
  const [now, setNow] = useState<Work>(() => work.get(key) ?? { past: [start], at: 0 });
  const last = useRef({ what: "", at: 0 });
  const keep = (next: Work) => (work.set(key, next), next);
  const set = useCallback((change: (r: Recipe) => Recipe, what = "") => {
    const t = performance.now();
    const joined = what !== "" && last.current.what === what && t - last.current.at < 1200;
    last.current = { what, at: t };
    setNow(({ past, at }) => {
      const next = change(past[at]!);
      return same(next, past[at]) ? { past, at } : keep(joined && at > 0 ? { past: [...past.slice(0, at), next], at } : { past: [...past.slice(0, at + 1), next], at: at + 1 });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is the same as long as the Studio is open
  }, [key]);
  const step = (by: number) => {
    last.current = { what: "", at: 0 };
    setNow((w) => keep({ ...w, at: Math.min(w.past.length - 1, Math.max(0, w.at + by)) }));
  };
  return { recipe: now.past[now.at]!, set, undo: now.at > 0 ? () => step(-1) : undefined, redo: now.at < now.past.length - 1 ? () => step(1) : undefined, done: () => void work.delete(key) };
}

export function Darkroom({ homeId, id }: { homeId: string; id: string }) {
  const { library, circle, drafts, send, develop: make, busy, href, gateway } = useStudio();
  const { locale, format } = useStudioWords();
  const { darkroom: w } = workshopTexts(locale);
  const record = records(library).find((r) => r.stored.listing.id === homeId);
  const edit: ListingOverride = drafts.get(homeId)?.edit ?? record?.edit ?? { id: homeId };
  const used = edit.versions?.[id];
  /** A version that waits for the seller is the one to go on with. */
  const waiting = versionInUse(library, edit.waiting, id)?.id;
  const shownNow = library.versions[waiting ?? used ?? ""];
  const seller = sellersOf(circle, homeId)[0];
  const [wait, setWait] = useState(!!waiting);
  const start = useMemo(() => shownNow?.recipe ?? {}, [shownNow]);
  const { recipe, set, undo, redo, done } = useWork(`${homeId}.${id}`, start);
  const [tool, setTool] = useState<Tool>("light");
  const [comparing, setComparing] = useState(false);
  const [said, setSaid] = useState("");
  const [chosen, setChosen] = useState<string>();
  const [ratio, setRatio] = useState<number>();
  const kept = library.media[id];
  const negative = useNegative(kept);
  const original = negative.status === "ready" ? negative.pixels : undefined;
  const made = useMade(recipe.made, gateway.result);
  const media = [...(record?.stored.listing.media ?? []), ...(edit.pictures ?? [])];
  const name = edit.alt?.[id] ?? media.find((m) => m.id === id)?.caption ?? "";
  const label = joinLabels(kept?.declared, labelOf(recipe));
  const refusal = refusalOf(recipe);
  const fixing = recipe.paint?.find((p) => FIX + p.id === chosen);
  const dirty = !same(tidy(recipe), tidy(start));
  const [zoom, setZoom] = useState(1);

  // The pictures in the order of the home, so that one can go on to the next without leaving the room.
  const { work } = useStudio();
  const photos = media.filter((m) => m.kind === "photo" && library.media[m.id]).map((m) => m.id);
  const next = photos[photos.indexOf(id) + 1];
  const unsavedOf = (m: string) => {
    const at = work.get(`${homeId}.${m}`);
    return !!at && !same(tidy(at.past[at.at]!), tidy(library.versions[versionInUse(library, edit.waiting, m)?.id ?? edit.versions?.[m] ?? ""]?.recipe ?? {}));
  };

  // The keys everybody knows. In a field they belong to the field.
  const keys = useRef({ undo, redo });
  useEffect(() => void (keys.current = { undo, redo }));
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target as Element).matches("textarea, input:not([type=range], [type=checkbox])")) return;
      const key = e.key.toLowerCase();
      const act = key === "z" ? (e.shiftKey ? "redo" : "undo") : key === "y" ? "redo" : undefined;
      if (!act) return;
      e.preventDefault();
      keys.current[act]?.();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);

  /** What the picture looks like while one tool is out. */
  const view: Recipe = useMemo(() => {
    if (comparing || !(ON_ORIGINAL.has(tool) || tool === "shape")) return recipe;
    const { shape, texts: _t, ...rest } = recipe;
    return tool === "shape" ? { ...rest, shape: { ...shape, crop: undefined } } : rest;
  }, [recipe, tool, comparing]);
  const lens = original && lensOf(view.shape, kept!.width, kept!.height);

  const choose = (next: Tool) => {
    setTool(next);
    setChosen(undefined);
    setSaid("");
  };
  /** Puts a version on the page, or lets it wait for the seller and leaves the page as it is. */
  const withVersion = (e: ListingOverride, version?: string, waits?: boolean): ListingOverride => {
    const { [id]: _w, ...others } = e.waiting ?? {};
    if (waits && version) return { ...e, waiting: { ...others, [id]: version } };
    const { [id]: _old, ...rest } = e.versions ?? {};
    return { ...e, waiting: others, versions: version ? { ...rest, [id]: version } : rest };
  };
  /** Saved at once. What is typed about the home but not saved stays as it is, and learns of the new picture. */
  async function show(version?: string, waits?: boolean) {
    const draft = drafts.get(homeId);
    if (draft) drafts.set(homeId, { ...draft, edit: withVersion(draft.edit, version, waits) });
    return send({ do: "edit", edit: withVersion(record?.edit ?? { id: homeId }, version, waits) });
  }
  async function save(): Promise<boolean> {
    const clean = tidy(recipe);
    if (isUntouched(clean)) {
      if (!(await show(undefined))) return false;
      done();
      setSaid(w.asOriginal);
      return true;
    }
    const version = await make({ of: id, recipe: clean, title: name });
    if (!version) return false;
    if (clean.made?.test) {
      setSaid(w.test.saved);
      return false;
    }
    const waits = wait && !!seller;
    if (!(await show(version, waits))) return false;
    done();
    setSaid(waits ? w.keptWaiting : w.kept);
    return true;
  }

  if (!record || !kept) return null;
  const panel: Record<Tool, ReactNode> = {
    light: <LightTool recipe={recipe} set={set} original={original} say={setSaid} />,
    shape: <ShapeTool recipe={recipe} set={set} original={original} ratio={ratio} setRatio={setRatio} say={setSaid} />,
    hide: <HideTool recipe={recipe} set={set} chosen={chosen} setChosen={setChosen} />,
    furnish: <ModelToolPanel tool="furnish" of={id} recipe={recipe} set={set} say={setSaid} />,
    change: <ChangeTool of={id} recipe={recipe} set={set} chosen={chosen} setChosen={setChosen} say={setSaid} />,
    dusk: <DuskTool recipe={recipe} set={set} chosen={chosen} setChosen={setChosen} original={original} />,
    texts: <TextTool recipe={recipe} set={set} chosen={chosen} setChosen={setChosen} />,
    versions: <VersionList of={id} used={used} waiting={waiting} onShow={(v) => void show(v?.id).then((ok) => { if (ok) { done(); set(() => v?.recipe ?? {}); } })} onWork={(v) => set(() => v.recipe)} />,
  };

  return (
    <>
      <Head homeId={homeId} here="pictures" title={name || w.title} />
      {photos.length > 1 && <Reel photos={photos} id={id} hrefOf={(m) => href(`bild-${homeId}.${m}`)} shownAs={(m) => versionInUse(library, edit.versions, m)?.id ?? m} name={(m) => edit.alt?.[m] ?? media.find((x) => x.id === m)?.caption ?? ""} unsaved={unsavedOf} />}
      <div className={css.room}>
        <div className={css.stage}>
          {negative.status === "failed" ? (
            <p role="alert">{w.failed}</p>
          ) : (
            <Picture zoom={comparing ? 1 : zoom} size={lens ?? kept} original={original} made={made} recipe={view} label={label} comparing={comparing} alt={name || w.title} waiting={w.loading} words={{ before: w.before, after: w.after, slider: w.slider }}>
              {!comparing && tool === "shape" && <Crop box={recipe.shape?.crop ?? [0, 0, 100, 100]} ratio={ratio && lens ? ratio / (lens.width / lens.height) : undefined} cornerName={w.shape.corner} onChange={(crop) => set((r) => ({ ...r, shape: { ...r.shape, crop: round(crop) } }), "crop")} />}
              {!comparing && tool === "hide" && (
                <Boxes
                  items={(recipe.hide ?? []).map((h, i) => ({ id: h.id, box: h.box, name: `${w.hide.kinds[h.kind]}, ${w.area.one(i + 1)}` }))}
                  chosen={chosen}
                  onChoose={setChosen}
                  tap={[8, 8 * (lens ? lens.width / lens.height : 1.5)]}
                  onChange={(which, box) => set((r) => ({ ...r, hide: r.hide?.map((h) => (h.id === which ? { ...h, box: round(box) } : h)) }), `hide.${which}`)}
                  onRemove={(which) => set((r) => ({ ...r, hide: r.hide?.filter((h) => h.id !== which) }))}
                  onDraw={(box) => {
                    const fresh = newName();
                    set((r) => ({ ...r, hide: [...(r.hide ?? []), { id: fresh, kind: r.hide?.at(-1)?.kind ?? "face", box: round(box) }] }));
                    setChosen(fresh);
                  }}
                />
              )}
              {!comparing && (tool === "furnish" || (tool === "change" && chosen === "wish")) && <ModelArea tool={tool === "furnish" ? "furnish" : "possibility"} recipe={recipe} name={w.area.one(1)} />}
              {!comparing && tool === "change" && fixing && (
                <Dots
                  spots={fixing.fix ?? []}
                  area={fixing.area}
                  name={w.change.fixed}
                  onChange={(fix) => set((r) => ({ ...r, paint: r.paint?.map((p) => (p.id === fixing.id ? { ...p, fix: fix.map((s) => s.map((v) => Math.round(v * 10) / 10) as Spot) } : p)) }), fix.length === fixing.fix?.length ? "fix" : "")}
                />
              )}
              {!comparing && tool === "change" && chosen !== "wish" && !fixing && (
                <Corners
                  walls={(recipe.paint ?? []).map((p, i) => ({ id: p.id, area: p.area, name: w.change.wall(i + 1) }))}
                  chosen={chosen}
                  pointName={w.area.point}
                  onChoose={setChosen}
                  onChange={(which, area) => {
                    const fresh = which ?? newName();
                    const spots = area.map((s) => s.map((v) => Math.round(v * 10) / 10) as Spot);
                    set((r) => {
                      const walls = r.paint ?? [];
                      if (!area.length) return { ...r, paint: walls.filter((p) => p.id !== fresh) };
                      return { ...r, paint: walls.some((p) => p.id === fresh) ? walls.map((p) => (p.id === fresh ? { ...p, area: spots } : p)) : [...walls, { id: fresh, area: spots, colour: walls.at(-1)?.colour ?? WALLS.linen }] };
                    }, which ? `wall.${which}.${area.length}` : "");
                    setChosen(fresh);
                  }}
                />
              )}
              {!comparing && tool === "dusk" && (
                <Boxes
                  items={(recipe.dusk?.windows ?? []).map((a, i) => ({ id: String(i), box: boxAround(a), name: w.area.window(i + 1) }))}
                  chosen={chosen}
                  onChoose={setChosen}
                  tap={[7, 14]}
                  onChange={(which, box) => set((r) => ({ ...r, dusk: r.dusk && { ...r.dusk, windows: r.dusk.windows.map((a, i) => (String(i) === which ? cornersOf(round(box)) : a)) } }), `window.${which}`)}
                  onRemove={(which) => set((r) => ({ ...r, dusk: r.dusk && { ...r.dusk, windows: r.dusk.windows.filter((_, i) => String(i) !== which) } }))}
                  onDraw={(box) => {
                    setChosen(String(recipe.dusk?.windows.length ?? 0));
                    set((r) => ({ ...r, dusk: { where: r.dusk?.where ?? "outside", strength: r.dusk?.strength || 70, windows: [...(r.dusk?.windows ?? []), cornersOf(round(box))] } }));
                  }}
                />
              )}
              {!comparing && tool === "texts" && <Words texts={recipe.texts ?? []} chosen={chosen} endName={w.texts.end} onChoose={setChosen} onChange={(text) => set((r) => ({ ...r, texts: r.texts?.map((x) => (x.id === text.id ? text : x)) }), `text.${text.id}`)} onRemove={(which) => set((r) => ({ ...r, texts: r.texts?.filter((x) => x.id !== which) }))} />}
            </Picture>
          )}
          <div className={css.under}>
            <button type="button" className={css.compareButton} aria-pressed={comparing} disabled={!original} onClick={() => setComparing(!comparing)}>
              {w.compare}
            </button>
            <div className={css.zoom} role="group" aria-label={w.zoom}>
              <button type="button" disabled={zoom === 1 || comparing} aria-label={w.zoomOut} onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) - 1]!)}>
                <Icon name="minus" />
              </button>
              <output>{format.percent(zoom)}</output>
              <button type="button" disabled={zoom === ZOOMS.at(-1) || comparing} aria-label={w.zoomIn} onClick={() => setZoom(ZOOMS[ZOOMS.indexOf(zoom) + 1]!)}>
                <Icon name="plus" />
              </button>
            </div>
          </div>
        </div>
        <div className={css.side}>
          <div className={css.tools} role="group" aria-label={w.toolList}>
            {TOOLS.map((x) => (
              <button key={x} type="button" aria-pressed={tool === x} data-used={usedBy(recipe, x) || undefined} onClick={() => choose(x)}>
                {w.tools[x]}
              </button>
            ))}
          </div>
          <div className={css.panel} key={tool}>
            {panel[tool]}
          </div>
          <div className={css.label} data-needs={!!label || undefined}>
            {refusal && (
              <p className={studio.error} role="alert">
                {w.noSave}. {w.refused[refusal]}
              </p>
            )}
            {label ? (
              <p>
                <span className="soft">{w.label}: </span>
                {labelText(label, locale)}.
              </p>
            ) : (
              dirty && <p className="soft">{w.noLabel}</p>
            )}
            {seller && dirty && !isUntouched(tidy(recipe)) && (
              <label className={studio.check}>
                <input type="checkbox" checked={wait} onChange={(e) => setWait(e.target.checked)} />
                <span>{w.waitForSeller}</span>
              </label>
            )}
            <p role="status">{said}</p>
          </div>
        </div>
      </div>
      <div className={`${studio.bar} ${css.foot}`}>
        <button type="button" className={studio.second} onClick={undo} disabled={!undo || busy}>
          {w.undo}
        </button>
        <button type="button" className={studio.second} onClick={redo} disabled={!redo || busy}>
          {w.redo}
        </button>
        {next && dirty && (
          <button type="button" className={studio.second} disabled={busy || !!refusal || !original} onClick={() => void save().then((ok) => ok && (location.href = href(`bild-${homeId}.${next}`)))}>
            {w.saveNext}
          </button>
        )}
        <button type="button" className="action" onClick={() => void save()} disabled={busy || !dirty || !!refusal || !original}>
          {busy ? w.saving : w.save}
        </button>
      </div>
    </>
  );
}

const round = (b: Box): Box => b.map((v) => Math.round(v * 10) / 10) as Box;
const usedBy = (r: Recipe, tool: Tool): boolean => {
  const clean = tidy(r);
  return tool === "furnish" ? clean.made?.tool === "furnish" : tool === "change" ? !!clean.paint || clean.made?.tool === "possibility" : tool !== "versions" && !!clean[tool];
};

/** Every picture of the home in one strip. What has been begun but not saved carries a mark. */
function Reel({ photos, id, hrefOf, shownAs, name, unsaved }: { photos: string[]; id: string; hrefOf(m: string): string; shownAs(m: string): string; name(m: string): string; unsaved(m: string): boolean }) {
  const { locale } = useStudioWords();
  const { darkroom: w } = workshopTexts(locale);
  const strip = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const at = strip.current?.querySelector<HTMLElement>("[aria-current]");
    if (at) strip.current!.scrollLeft = at.offsetLeft - strip.current!.offsetLeft - strip.current!.clientWidth / 2 + at.clientWidth / 2;
  }, [id]);
  return (
    <ol ref={strip} className={css.reel} aria-label={w.reel}>
      {photos.map((m, i) => {
        const waits = m !== id && unsaved(m);
        return (
          <li key={m} data-unsaved={waits || undefined}>
            <a href={hrefOf(m)} aria-current={m === id ? "true" : undefined} aria-label={`${name(m) || i + 1}${waits ? `, ${w.notSaved}` : ""}`}>
              <Thumb id={shownAs(m)} sizes="5rem" />
            </a>
          </li>
        );
      })}
    </ol>
  );
}

const ZOOMS = [1, 1.5, 2, 3];

/** What a model gave, fetched once. */
function useMade(made: Made | undefined, address: (id: string) => string): Pixels | undefined {
  const [found, setFound] = useState<{ file: string; pixels: Pixels }>();
  const file = made?.file;
  useEffect(() => {
    if (!file) return;
    let on = true;
    readPixels(address(file), 1100).then((pixels) => on && setFound({ file, pixels }), () => {});
    return () => void (on = false);
  }, [file, address]);
  return found && found.file === file ? found.pixels : undefined;
}

/** The picture, drawn again each time something changes: small while a finger is moving, larger when it rests. */
function Picture({ zoom, size, original, made, recipe, label, comparing, alt, waiting, words, children }: { zoom: number; size: { width: number; height: number }; original?: Pixels; made?: Pixels; recipe: Recipe; label: ReturnType<typeof labelOf>; comparing: boolean; alt: string; waiting: string; words: { before: string; after: string; slider: string }; children: ReactNode }) {
  const { locale } = useStudioWords();
  const canvas = useRef<HTMLCanvasElement>(null);
  const before = useRef<HTMLCanvasElement>(null);
  const [letters, setLetters] = useState(false);
  useEffect(() => void lettersReady().then(() => setLetters(true)), []);
  // A change that waits for its picture is shown without it until it is there.
  const shown = recipe.made && !made ? { ...recipe, made: undefined } : recipe;
  const key = JSON.stringify([shown, label?.[locale]]);
  useEffect(() => {
    if (!original || !letters) return;
    let rest: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      const from = performance.now();
      const quick = quickly(original, shown, made);
      put(canvas.current, quick, shown, label, locale);
      const perPoint = (performance.now() - from) / (quick.width * quick.height);
      // As large as this phone can make it in a quarter of a second.
      const most = [1100, 900, 760, 560].find((l) => perPoint * l * l * 0.7 < 250) ?? 420;
      rest = setTimeout(() => {
        if (!canvas.current) return;
        put(canvas.current, develop(small(original, most), shown, made && small(made, most)), shown, label, locale);
        canvas.current.dataset.ready = key.length.toString(36);
      }, 170);
    });
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(rest);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key says all there is to know about the recipe and the label
  }, [key, original, made, letters]);
  const shape = JSON.stringify(recipe.shape ?? {});
  useEffect(() => {
    if (comparing && original && before.current) put(before.current, develop(small(original, 1100), { shape: recipe.shape }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the lines decide where things are
  }, [comparing, original, shape]);
  const main = <canvas ref={canvas} role="img" aria-label={alt} className={css.canvas} />;
  // What stood in the middle stays in the middle.
  const view = useRef<HTMLDivElement>(null);
  const last = useRef(zoom);
  useLayoutEffect(() => {
    const v = view.current;
    if (!v || last.current === zoom) return;
    const by = zoom / last.current;
    last.current = zoom;
    v.scrollTo({ left: (v.scrollLeft + v.clientWidth / 2) * by - v.clientWidth / 2, top: (v.scrollTop + v.clientHeight / 2) * by - v.clientHeight / 2, behavior: "instant" });
  }, [zoom]);
  return (
    <div ref={view} className={css.window} style={{ "--ratio": size.width / size.height, "--zoom": zoom } as React.CSSProperties} data-zoomed={zoom > 1 || undefined} tabIndex={zoom > 1 ? 0 : undefined}>
      <div className={css.picture} aria-busy={!original}>
        {!original && <p className={css.waiting}>{waiting}</p>}
        {comparing ? <Compare after={main} before={<canvas ref={before} className={css.canvas} aria-hidden="true" />} words={words} /> : main}
        {original && children}
      </div>
    </div>
  );
}

type Set = (change: (r: Recipe) => Recipe, what?: string) => void;
interface ToolProps {
  recipe: Recipe;
  set: Set;
}
interface Choosing extends ToolProps {
  chosen?: string;
  setChosen(id?: string): void;
}

function LightTool({ recipe, set, original, say }: ToolProps & { original?: Pixels; say(s: string): void }) {
  const { w } = useW();
  const light = recipe.light ?? {};
  return (
    <>
      <p className={studio.choices}>
        <button
          type="button"
          className={studio.second}
          disabled={!original}
          onClick={() => {
            const found = autoLight(small(original!, 480));
            const { exposure: _e, shadows: _s, highlights: _h, contrast: _c, warmth: _w, tint: _t, ...rest } = light;
            say(Object.keys(found).length ? "" : w.light.good);
            set((r) => ({ ...r, light: { ...rest, ...found } as Light }));
          }}
        >
          {w.light.auto}
        </button>
        {tidy({ light }).light && (
          <button type="button" className={studio.small} onClick={() => set((r) => ({ ...r, light: undefined }))}>
            {w.reset}
          </button>
        )}
      </p>
      <Looks original={original} light={light} onPick={(next) => (say(""), set((r) => ({ ...r, light: Object.keys(next).length ? next : undefined })))} />
      {LIGHT_KEYS.map((k) => (
        <Slider key={k} name={w.light.keys[k]} value={light[k] ?? 0} onChange={(v) => set((r) => ({ ...r, light: { ...r.light, [k]: v } }), `light.${k}`)} />
      ))}
    </>
  );
}

/** Ready looks, shown on the picture itself. Each starts from the careful suggestion, so none of them shows the home as it is not. */
function Looks({ original, light, onPick }: { original?: Pixels; light: Light; onPick(l: Light): void }) {
  const { w } = useW();
  const choices = useMemo(() => {
    if (!original) return [];
    const from = small(original, 480);
    return (Object.keys(LOOKS) as LookName[]).map((name) => ({ name, light: styled(from, name) }));
  }, [original]);
  if (!original) return null;
  return (
    <fieldset className={css.looks}>
      <legend>{w.light.looks}</legend>
      {choices.map((c) => (
        <button key={c.name} type="button" aria-pressed={same(tidy({ light: c.light }), tidy({ light }))} onClick={() => onPick(c.light)}>
          <LookPicture original={original} light={c.light} />
          {w.light.lookNames[c.name]}
        </button>
      ))}
    </fieldset>
  );
}
function LookPicture({ original, light }: { original: Pixels; light: Light }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => void (canvas.current && put(canvas.current, develop(small(original, 160), { light }))), [original, light]);
  return <canvas ref={canvas} aria-hidden="true" />;
}

const RATIOS = [["3:2", 3 / 2], ["4:3", 4 / 3], ["1:1", 1], ["4:5", 4 / 5], ["16:9", 16 / 9]] as const;
function ShapeTool({ recipe, set, original, ratio, setRatio, say }: ToolProps & { original?: Pixels; ratio?: number; setRatio(r?: number): void; say(s: string): void }) {
  const { w, format } = useW();
  const shape = recipe.shape ?? {};
  const put = (next: Partial<Shape>, what?: string) => set((r) => ({ ...r, shape: { ...r.shape, ...next } }), what);
  const cut = (to: number | undefined) => {
    setRatio(to);
    if (!to || !original) return put({ crop: undefined });
    const { width, height } = lensOf({ ...shape, crop: undefined }, original.width, original.height);
    const r = to / (width / height);
    const [cw, ch] = r > 1 ? [100, 100 / r] : [100 * r, 100];
    put({ crop: round(boxAt([50, 50], cw, ch)) });
  };
  return (
    <>
      <p className={studio.choices}>
        <button
          type="button"
          className={studio.second}
          disabled={!original}
          onClick={() => {
            const found = autoShape(develop(small(original!, 640), { shape: { turn: shape.turn } }));
            say(Object.keys(found).length ? "" : w.shape.straight);
            if (Object.keys(found).length) put(found);
          }}
        >
          {w.shape.auto}
        </button>
        <button type="button" className={studio.second} onClick={() => put({ turn: (((shape.turn ?? 0) + 90) % 360) as Shape["turn"], crop: undefined })}>
          {w.shape.turn}
        </button>
        {tidy({ shape }).shape && (
          <button type="button" className={studio.small} onClick={() => (setRatio(undefined), set((r) => ({ ...r, shape: undefined })))}>
            {w.reset}
          </button>
        )}
      </p>
      <Slider name={w.shape.keys.tilt} value={shape.tilt ?? 0} min={-10} max={10} step={0.1} unit="°" onChange={(v) => put({ tilt: v }, "tilt")} />
      {(["vertical", "horizontal", "lens"] as const).map((k) => (
        <Slider key={k} name={w.shape.keys[k]} value={shape[k] ?? 0} min={-30} max={30} onChange={(v) => put({ [k]: v }, k)} />
      ))}
      <fieldset className={css.swatches}>
        <legend>{w.shape.crop}</legend>
        <button type="button" aria-pressed={!ratio && !!shape.crop} onClick={() => (setRatio(undefined), put({ crop: shape.crop ?? [5, 5, 90, 90] }))}>
          {w.shape.free}
        </button>
        {RATIOS.map(([name, r]) => (
          <button key={name} type="button" aria-pressed={ratio === r} onClick={() => cut(r)}>
            {name}
          </button>
        ))}
        <button type="button" aria-pressed={!shape.crop} onClick={() => cut(undefined)}>
          {w.shape.whole}
        </button>
      </fieldset>
      <p className="soft">
        {w.shape.cropHint} {shape.crop && `${format.number(Math.round((shape.crop[2] * shape.crop[3]) / 100))} %`}
      </p>
    </>
  );
}

const KINDS: HiddenKind[] = ["face", "photo", "plate", "name"];
function HideTool({ recipe, set, chosen, setChosen }: Choosing) {
  const { w } = useW();
  const boxes = recipe.hide ?? [];
  const now = boxes.find((b) => b.id === chosen);
  return (
    <>
      <p>{w.hide.text}</p>
      <Choice name={w.tools.hide} options={KINDS.map((k) => [k, w.hide.kinds[k]])} value={now?.kind} onChange={(kind) => now && set((r) => ({ ...r, hide: r.hide!.map((h) => (h.id === now.id ? { ...h, kind } : h)) }))} disabled={!now} />
      <p className={studio.choices}>
        <button
          type="button"
          className={studio.second}
          onClick={() => {
            const fresh = newName();
            set((r) => ({ ...r, hide: [...(r.hide ?? []), { id: fresh, kind: now?.kind ?? "face", box: [45, 42, 10, 15] }] }));
            setChosen(fresh);
          }}
        >
          {w.hide.add}
        </button>
      </p>
      {now && <Measures box={now.box} onChange={(box) => set((r) => ({ ...r, hide: r.hide!.map((h) => (h.id === now.id ? { ...h, box } : h)) }), `hide.${now.id}`)} onRemove={() => (set((r) => ({ ...r, hide: r.hide!.filter((h) => h.id !== now.id) })), setChosen(undefined))} />}
      <p className="soft">{w.hide.noted}</p>
    </>
  );
}

/** The size of a box, for those who would rather not drag. */
function Measures({ box, onChange, onRemove }: { box: Box; onChange(b: Box): void; onRemove(): void }) {
  const { w } = useW();
  const [x, y, bw, bh] = box;
  return (
    <>
      <Slider name={w.area.width} min={1} max={100} unit=" %" value={Math.round(bw)} onChange={(v) => onChange(boxAt([x + bw / 2, y + bh / 2], v, bh))} />
      <Slider name={w.area.height} min={1} max={100} unit=" %" value={Math.round(bh)} onChange={(v) => onChange(boxAt([x + bw / 2, y + bh / 2], bw, v))} />
      <p className="soft">{w.area.keys}</p>
      <button type="button" className={studio.small} onClick={onRemove}>
        {w.area.remove}
      </button>
    </>
  );
}

/** Where a model is to work. Kept outside the recipe until there is a picture to put there. */
const wishes = new Map<ModelTool, Box>();
const heard = new Set<() => void>();
const FIRST: Box = [15, 40, 70, 50];
function useWish(tool: ModelTool): [Box, (b: Box) => void] {
  const [, again] = useState(0);
  useEffect(() => {
    const hear = () => again((n) => n + 1);
    heard.add(hear);
    return () => void heard.delete(hear);
  }, []);
  return [wishes.get(tool) ?? FIRST, (b) => (wishes.set(tool, b), heard.forEach((h) => h()))];
}
function ModelArea({ tool, recipe, name }: { tool: ModelTool; recipe: Recipe; name: string }) {
  const [area, setArea] = useWish(tool);
  if (recipe.made?.tool === tool) return null;
  return <Boxes items={[{ id: "area", box: area, name }]} chosen="area" onChoose={() => {}} onChange={(_, b) => setArea(round(b))} onRemove={() => setArea(FIRST)} onDraw={(b) => setArea(round(b))} tap={[70, 50]} />;
}
function ModelToolPanel({ tool, of, recipe, set, say, says }: ToolProps & { tool: ModelTool; of: string; say(s: string): void; says?: { sv: string; en: string } }) {
  const { askModel, busy, gateway } = useStudio();
  const { w } = useW();
  const [area, setArea] = useWish(tool);
  const [style, setStyle] = useState<NonNullable<Made["style"]>>(recipe.made?.style ?? "nordic");
  const now = recipe.made?.tool === tool ? recipe.made : undefined;
  const asked: Omit<Made, "file" | "test"> = tool === "furnish" ? { tool, area, style } : { tool, area, says: { sv: says?.sv.trim() ?? "", en: says?.en.trim() || says?.sv.trim() || "" } };
  const no = refusalOf({ made: { ...asked, file: "asked" } });
  async function ask() {
    say("");
    const got = await askModel({ of, made: asked, hide: recipe.hide });
    if (!got) return;
    if ("why" in got) return say(w.test[got.why]);
    set((r) => ({ ...r, made: { ...asked, file: got.id, ...(got.test ? { test: true } : {}) } }));
  }
  return (
    <>
      {tool === "furnish" && <p>{w.furnish.text}</p>}
      {tool === "furnish" && <Choice name={w.furnish.style} options={(["nordic", "classic", "warm", "family"] as const).map((s) => [s, w.furnish.styles[s]])} value={style} onChange={(s) => setStyle(s)} />}
      {!now && <Measures box={area} onChange={(b) => setArea(round(b))} onRemove={() => setArea(FIRST)} />}
      {no && no !== "wish" && <p className={studio.error}>{w.refused[no]}</p>}
      <p className={studio.choices}>
        <button type="button" className={studio.second} disabled={busy || !!no} onClick={() => void ask()}>
          {busy ? w.furnish.making : now ? w.furnish.again : w.furnish.make}
        </button>
        {now && (
          <button type="button" className={studio.small} onClick={() => set((r) => ({ ...r, made: undefined }))}>
            {tool === "furnish" ? w.furnish.drop : w.change.drop}
          </button>
        )}
      </p>
      {!gateway.model && (
        <div className={studio.warn}>
          <h2>{w.test.title}</h2>
          <p>{w.test.text}</p>
        </div>
      )}
    </>
  );
}

/** The chosen wall is having its colour put right, one tap for each thing. */
const FIX = "fix:";

function ChangeTool({ of, recipe, set, chosen, setChosen, say }: Choosing & { of: string; say(s: string): void }) {
  const { w, locale } = useW();
  const id = useId();
  const walls = recipe.paint ?? [];
  const fixing = chosen?.startsWith(FIX);
  const now = walls.find((p) => p.id === chosen?.replace(FIX, "")) ?? (chosen === "wish" ? undefined : walls.at(-1));
  const setFix = (fix: Spot[]) => set((r) => ({ ...r, paint: r.paint!.map((p) => (p.id === now!.id ? { ...p, fix } : p)) }));
  const wishing = chosen === "wish";
  const [says, setSays] = useState(recipe.made?.says ?? { sv: "", en: "" });
  const both = { sv: workshopTexts("sv").darkroom.change.presets, en: workshopTexts("en").darkroom.change.presets };
  return (
    <>
      <Choice name={w.tools.change} options={[["paint", w.change.paint], ["wish", w.change.wish]] as const} value={wishing ? "wish" : "paint"} onChange={(v) => setChosen(v === "wish" ? "wish" : walls.at(-1)?.id)} />
      {!wishing ? (
        <>
          <p>{fixing ? w.change.fixText : w.change.paintText}</p>
          {walls.length > 0 && <Choice name={w.change.paint} options={walls.map((p, i) => [p.id, w.change.wall(i + 1)] as const)} value={now?.id} onChange={setChosen} />}
          {now && (
            <fieldset className={css.colours}>
              <legend>{w.change.colour}</legend>
              {(Object.keys(WALLS) as (keyof typeof WALLS)[]).map((k) => (
                <button key={k} type="button" aria-pressed={now.colour === WALLS[k]} onClick={() => set((r) => ({ ...r, paint: r.paint!.map((p) => (p.id === now.id ? { ...p, colour: WALLS[k] } : p)) }))}>
                  <i style={{ background: WALLS[k] }} />
                  {w.change.colours[k]}
                </button>
              ))}
              <label>
                <input type="color" value={now.colour} onChange={(e) => set((r) => ({ ...r, paint: r.paint!.map((p) => (p.id === now.id ? { ...p, colour: e.target.value } : p)) }), "colour")} />
                {w.change.own}
              </label>
            </fieldset>
          )}
          {now && now.area.length > 2 && (
            <p className={studio.choices}>
              <button type="button" className={studio.second} aria-pressed={!!fixing} onClick={() => setChosen(fixing ? now.id : FIX + now.id)}>
                {fixing ? w.change.fixDone : w.change.fix}
              </button>
              {fixing && (
                <button type="button" className={studio.small} onClick={() => setFix([...(now.fix ?? []), [0, 1].map((k) => Math.round(now.area.reduce((sum, s) => sum + s[k]!, 0) / now.area.length)) as Spot])}>
                  {w.change.fixAdd}
                </button>
              )}
              {!!now.fix?.length && (
                <button type="button" className={studio.small} onClick={() => setFix([])}>
                  {w.change.fixNone}
                </button>
              )}
            </p>
          )}
          {walls.length > 0 && !fixing && (
            <p className={studio.choices}>
              <button type="button" className={studio.second} disabled={(now?.area.length ?? 0) < 3} onClick={() => setChosen(newName())}>
                {w.change.newWall}
              </button>
              <button type="button" className={studio.small} onClick={() => (set((r) => ({ ...r, paint: r.paint!.filter((p) => p.id !== now!.id) })), setChosen(undefined))}>
                {w.area.remove}
              </button>
            </p>
          )}
        </>
      ) : (
        <>
          <p>{w.change.wishText}</p>
          <Choice name={w.change.wish} options={(Object.keys(both.sv) as (keyof typeof both.sv)[]).map((k) => [k, w.change.presets[k]] as const)} value={(Object.keys(both.sv) as (keyof typeof both.sv)[]).find((k) => both.sv[k] === says.sv)} onChange={(k) => setSays({ sv: both.sv[k], en: both.en[k] })} />
          <div className={studio.field}>
            <label htmlFor={`${id}-sv`}>{w.change.describe}</label>
            <input id={`${id}-sv`} value={says.sv} maxLength={200} aria-describedby={`${id}-hint`} onChange={(e) => setSays({ sv: e.target.value, en: "" })} />
            <p id={`${id}-hint`} className="soft">
              {w.change.describeHint}
            </p>
          </div>
          {says.sv && (
            <div className={studio.field}>
              <label htmlFor={`${id}-en`}>{locale === "sv" ? "På engelska" : "In English"}</label>
              <input id={`${id}-en`} lang="en" value={says.en} maxLength={200} onChange={(e) => setSays({ ...says, en: e.target.value })} />
            </div>
          )}
          <ModelToolPanel tool="possibility" of={of} recipe={recipe} set={set} say={say} says={says} />
        </>
      )}
    </>
  );
}

function DuskTool({ recipe, set, chosen, setChosen, original }: Choosing & { original?: Pixels }) {
  const { w } = useW();
  const dusk = recipe.dusk ?? { where: "outside" as const, strength: 0, windows: [] };
  const put = (next: Partial<typeof dusk>, what?: string) => set((r) => ({ ...r, dusk: { ...dusk, ...r.dusk, ...next } }), what);
  const box = chosen === undefined ? undefined : dusk.windows[Number(chosen)];
  const noSky = useMemo(() => dusk.strength > 0 && dusk.where === "outside" && !!original && !skyOf(small(original, 420)), [dusk.strength, dusk.where, original]);
  return (
    <>
      <p>{w.dusk.text}</p>
      <Choice name={w.tools.dusk} options={[["outside", w.dusk.where.outside], ["inside", w.dusk.where.inside]] as const} value={dusk.where} onChange={(where) => put({ where, strength: dusk.strength || 70 })} />
      <Slider name={w.dusk.strength} min={0} max={100} value={dusk.strength} onChange={(strength) => put({ strength }, "dusk")} />
      {noSky && <p className="soft">{w.dusk.noSky}</p>}
      <p className={studio.choices}>
        <button type="button" className={studio.second} onClick={() => (put({ strength: dusk.strength || 70, windows: [...dusk.windows, cornersOf([45, 40, 8, 16])] }), setChosen(String(dusk.windows.length)))}>
          {w.dusk.window}
        </button>
        {tidy({ dusk }).dusk && (
          <button type="button" className={studio.small} onClick={() => (set((r) => ({ ...r, dusk: undefined })), setChosen(undefined))}>
            {w.reset}
          </button>
        )}
      </p>
      {box && <Measures box={boxAround(box)} onChange={(b) => put({ windows: dusk.windows.map((a, i) => (i === Number(chosen) ? cornersOf(b) : a)) }, `window.${chosen}`)} onRemove={() => (put({ windows: dusk.windows.filter((_, i) => i !== Number(chosen)) }), setChosen(undefined))} />}
    </>
  );
}

const TEXT_KINDS: TextMark["kind"][] = ["room", "measure", "note"];
function TextTool({ recipe, set, chosen, setChosen }: Choosing) {
  const { w } = useW();
  const id = useId();
  const texts = recipe.texts ?? [];
  return (
    <>
      <p>{w.texts.text}</p>
      <p className={studio.choices}>
        {TEXT_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className={studio.second}
            onClick={() => {
              const fresh = newName();
              const at: Spot = [kind === "measure" ? 30 : 50, 30 + ((texts.length * 12) % 50)];
              set((r) => ({ ...r, texts: [...(r.texts ?? []), { id: fresh, kind, text: w.texts.samples[kind], at, ...(kind === "measure" ? { to: [70, at[1]] as Spot } : {}) }] }));
              setChosen(fresh);
            }}
          >
            {w.texts.add[kind]}
          </button>
        ))}
      </p>
      {texts.map((x) => (
        <div key={x.id} className={css.word} data-chosen={x.id === chosen || undefined}>
          <div className={studio.field}>
            <label htmlFor={`${id}-${x.id}`}>{w.texts.kinds[x.kind]}</label>
            <input id={`${id}-${x.id}`} value={x.text} maxLength={120} onFocus={() => setChosen(x.id)} onChange={(e) => set((r) => ({ ...r, texts: r.texts!.map((o) => (o.id === x.id ? { ...o, text: e.target.value } : o)) }), `word.${x.id}`)} />
          </div>
          <button type="button" className={studio.small} onClick={() => set((r) => ({ ...r, texts: r.texts!.filter((o) => o.id !== x.id) }))}>
            {w.area.remove}
            <span className="sr">: {x.text}</span>
          </button>
        </div>
      ))}
    </>
  );
}

/** Every version there is, with when, who and what. This is also the log of the picture. */
function VersionList({ of, used, waiting, onShow, onWork }: { of: string; used?: string; waiting?: string; onShow(v?: PictureVersion): void; onWork(v: PictureVersion): void }) {
  const { library, circle, busy } = useStudio();
  const { w, moment, locale } = useW();
  const all = versionsOf(library, of);
  const who = (id: string) => circle.people.find((p) => p.id === id)?.name ?? id;
  return (
    <ol className={css.versions}>
      {!all.length && <li className="soft">{w.versions.none}</li>}
      {all.map((v) => {
        const old = v.base !== library.media[of]?.path;
        return (
          <li key={v.id}>
            <Thumb id={v.id} sizes="6rem" />
            <div>
              <p>{w.versions.made(moment(v.at), who(v.by))}</p>
              <p className="soft">
                {stepsIn(v.recipe).map((s) => w.versions.steps[s]).join(", ")}
              </p>
              {v.label && <p className={studio.flag}>{labelText(v.label, locale)}</p>}
              {v.test && <p className={studio.error}>{w.versions.test}</p>}
              {old && <p className={studio.error}>{w.versions.old}</p>}
              {v.id === waiting && <p>{w.versions.waiting}</p>}
              <p className={studio.choices}>
                {v.id === used && !old ? (
                  <b>{w.versions.shown}</b>
                ) : (
                  !v.test &&
                  !old && (
                    <button type="button" className={studio.small} disabled={busy} onClick={() => onShow(v)}>
                      {w.versions.show}
                    </button>
                  )
                )}
                <button type="button" className={studio.small} onClick={() => onWork(v)}>
                  {w.versions.on}
                </button>
              </p>
            </div>
          </li>
        );
      })}
      <li>
        <Thumb id={of} sizes="6rem" />
        <div>
          <p>{w.versions.original}</p>
          <p className="soft">{w.versions.originalText}</p>
          <p className={studio.choices}>
            {!used ? (
              <b>{w.versions.shown}</b>
            ) : (
              <button type="button" className={studio.small} disabled={busy} onClick={() => onShow(undefined)}>
                {w.versions.show}
              </button>
            )}
          </p>
        </div>
      </li>
    </ol>
  );
}

function useW() {
  const words = useStudioWords();
  return { ...words, w: workshopTexts(words.locale).darkroom };
}
