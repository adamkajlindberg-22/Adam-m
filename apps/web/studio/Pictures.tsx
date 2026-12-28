"use client";
import { useId, useRef, useState } from "react";
import { AROUND, placePicture, roomOf, versionInUse, type MediaItem } from "@ljuset/domain";
import { answerTexts } from "@ljuset/i18n/answers";
import { workshopTexts } from "@ljuset/i18n/workshop";
import { useStudio, useStudioWords } from "./context";
import { ExportPictures } from "./workshop/ExportPictures";
import type { SectionProps } from "./HomeEditor";
import type { UploadKind } from "./gateway";
import { Thumb } from "./Thumb";
import css from "./Studio.module.css";

/** All pictures, room by room, in the order a visitor walks. */
export function Pictures({ media, open: asked, known: saved, edit, onEdit }: SectionProps & { media: MediaItem[]; open: boolean; known: boolean }) {
  const { library, upload, busy, href } = useStudio();
  const { t, locale } = useStudioWords();
  const words = t.home.pictures;
  const workshop = workshopTexts(locale);
  const [open, setOpen] = useState<string>();
  const [progress, setProgress] = useState<[number, number]>();
  const dialog = useRef<HTMLDialogElement>(null);
  const photos = media.filter((m) => m.kind === "photo");
  const plans = media.filter((m) => m.kind === "floorplan");
  const known = new Set(media.map((m) => m.id));
  const groups = [
    ...(edit.rooms ?? []).map((r) => ({ id: r.id, label: r.label, ids: r.media.filter((m) => known.has(m)) })),
    { id: AROUND, label: words.around, ids: (edit.surroundings ?? []).filter((m) => known.has(m)) },
    { id: "", label: words.noRoom, ids: photos.map((m) => m.id).filter((m) => !roomOf(edit, m)) },
    { id: "plan", label: words.planLabel, ids: plans.map((m) => m.id) },
  ].filter((g) => g.ids.length);
  const cover = edit.hero && known.has(edit.hero) ? edit.hero : photos[0]?.id;
  const chosen = media.find((m) => m.id === open);
  // Opens for pictures that need sorting, and does not shut when the first of them has got its room.
  const wanted = asked || (photos.length > 0 && !edit.rooms);
  const [opened, setOpened] = useState(wanted);
  if (wanted && !opened) setOpened(true);

  async function add(files: File[], kind: UploadKind) {
    if (!files.length) return;
    const kept = await upload(files, kind, (n) => setProgress([n, files.length]));
    setProgress(undefined);
    const from = Math.max(0, ...media.map((m) => m.order)) + 1;
    if (kept.length) onEdit({ ...edit, pictures: [...(edit.pictures ?? []), ...kept.map(({ id }, i): MediaItem => ({ id, sourceUrl: "", order: from + i, kind: kind === "floorplan" ? "floorplan" : "photo" }))] });
  }
  const shownAs = (id: string) => versionInUse(library, edit.versions, id)?.id ?? id;
  const show = (id: string) => {
    setOpen(id);
    dialog.current?.showModal();
  };

  return (
    <details id="pictures" className={css.section} open={opened}>
      <summary>
        <h2>{t.home.sections.pictures}</h2>
        <span className="soft">{media.length || ""}</span>
      </summary>
      <div className={css.adders}>
        <Chooser label={words.add} accept="image/*" multiple disabled={busy} onFiles={(f) => add(f, "photo")} />
        <Chooser label={words.plan} accept="image/*" disabled={busy} onFiles={(f) => add(f, "floorplan")} />
        {saved && photos.length > 1 && (
          <a href={href(`serie-${edit.id}`)} className="quiet">
            {workshop.darkroom.series}
          </a>
        )}
        <span role="status" className="soft">
          {progress && words.adding(...progress)}
        </span>
      </div>
      {groups.map((g) => (
        <div key={g.id} className={css.room}>
          <h3>{g.label}</h3>
          <ul>
            {g.ids.map((id, i) => {
              const name = edit.alt?.[id] ?? media.find((m) => m.id === id)?.caption ?? `${g.label} ${i + 1}`;
              return (
                <li key={id}>
                  <button type="button" onClick={() => show(id)}>
                    <span className="sr">{words.edit(name)}</span>
                    <Thumb id={shownAs(id)} sizes="(min-width: 60rem) 14rem, 45vw" />
                    {id === cover && <span className={css.tag}>{words.cover}</span>}
                    {(edit.altered?.[id] || library.versions[shownAs(id)]?.label || library.media[id]?.declared) && <span className={css.tag}>{words.labelled}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <dialog ref={dialog} className={css.dialog} aria-label={t.home.sections.pictures} onClose={() => setOpen(undefined)}>
        {chosen && <PictureForm saved={saved} shown={shownAs(chosen.id)} key={chosen.id} item={chosen} cover={chosen.id === cover} edit={edit} onEdit={onEdit} onClose={() => dialog.current?.close()} />}
      </dialog>
      {saved && media.length > 0 && <ExportPictures homeId={edit.id} />}
    </details>
  );
}

function PictureForm({ item, cover, saved, shown, edit, onEdit, onClose }: SectionProps & { item: MediaItem; cover: boolean; saved: boolean; shown: string; onClose: () => void }) {
  const { t, locale } = useStudioWords();
  const { upload, busy, href } = useStudio();
  const workshop = workshopTexts(locale);
  const words = t.home.pictures;
  const id = useId();
  const [naming, setNaming] = useState(false);
  const [room, setRoom] = useState("");
  const altered = edit.altered?.[item.id];
  const [missing, setMissing] = useState(false);
  const own = edit.pictures?.some((p) => p.id === item.id);
  const alt = edit.alt?.[item.id] ?? item.caption ?? "";

  const setAlt = (value: string) => {
    const { [item.id]: _old, ...rest } = edit.alt ?? {};
    onEdit({ ...edit, alt: value ? { ...rest, [item.id]: value } : rest });
  };
  const setAltered = (what: string | undefined) => {
    const { [item.id]: old, ...rest } = edit.altered ?? {};
    setMissing(false);
    onEdit({ ...edit, altered: what === undefined ? rest : { ...rest, [item.id]: { ...old, what } } });
  };
  const done = () => {
    // A label that does not say what was changed helps nobody.
    if (altered && !altered.what.trim()) {
      setMissing(true);
      document.getElementById(`${id}-what`)?.focus();
      return;
    }
    if (naming && room.trim()) onEdit(placePicture(edit, item.id, { label: room }));
    onClose();
  };
  const remove = () => {
    const { [item.id]: _a, ...altTexts } = edit.alt ?? {};
    const { [item.id]: _b, ...labels } = edit.altered ?? {};
    const next = placePicture(edit, item.id, undefined);
    onEdit({ ...next, alt: altTexts, altered: labels, pictures: edit.pictures!.filter((p) => p.id !== item.id), hero: edit.hero === item.id ? undefined : edit.hero });
    onClose();
  };

  return (
    <div className={css.picture} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && (e.preventDefault(), done())}>
      <Thumb id={shown} sizes="(min-width: 60rem) 40rem, 100vw" alt={alt} />
      <div className={css.pictureFacts}>
        {item.kind === "photo" && (
          <>
            {saved ? (
              <a href={href(`bild-${edit.id}.${item.id}`)} className="action" onClick={onClose}>
                {answerTexts(locale).edit}
              </a>
            ) : (
              <p className="soft">{workshop.darkroom.saveFirst}</p>
            )}
            {cover ? (
              <p className={css.flag}>{words.cover}</p>
            ) : (
              <button type="button" className={css.second} onClick={() => onEdit({ ...edit, hero: item.id, heroFocus: undefined })}>
                {words.makeCover}
              </button>
            )}
            <div className={css.field}>
              <label htmlFor={`${id}-room`}>{words.room}</label>
              <select
                id={`${id}-room`}
                value={naming ? "+" : (roomOf(edit, item.id) ?? "")}
                onChange={(e) => {
                  setNaming(e.target.value === "+");
                  if (e.target.value !== "+") onEdit(placePicture(edit, item.id, e.target.value || undefined));
                }}
              >
                <option value="">{words.noRoom}</option>
                {(edit.rooms ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
                <option value={AROUND}>{words.around}</option>
                <option value="+">{words.newRoom}</option>
              </select>
            </div>
            {naming && (
              <div className={css.field}>
                <label htmlFor={`${id}-new`}>{words.newRoomName}</label>
                <input id={`${id}-new`} list={`${id}-rooms`} value={room} autoFocus onChange={(e) => setRoom(e.target.value)} />
                <datalist id={`${id}-rooms`}>
                  {words.rooms.map((r) => (
                    <option key={r} value={r} />
                  ))}
                </datalist>
              </div>
            )}
          </>
        )}
        <div className={css.field}>
          <label htmlFor={`${id}-alt`}>{words.alt}</label>
          <input id={`${id}-alt`} value={alt} maxLength={300} aria-describedby={`${id}-alt-hint`} onChange={(e) => setAlt(e.target.value)} />
          <p id={`${id}-alt-hint`} className="soft">
            {words.altHint}
          </p>
        </div>
        <label className={css.check}>
          <input type="checkbox" checked={!!altered} onChange={(e) => setAltered(e.target.checked ? "" : undefined)} />
          <span>{words.altered}</span>
        </label>
        {altered && (
          <div className={css.field}>
            <label htmlFor={`${id}-what`}>{words.what}</label>
            <input id={`${id}-what`} value={altered.what} maxLength={300} aria-invalid={missing} aria-describedby={`${id}-what-hint`} onChange={(e) => setAltered(e.target.value)} />
            <p id={`${id}-what-hint`} className={missing ? css.error : "soft"}>
              {missing ? words.whatNeeded : words.whatHint}
            </p>
          </div>
        )}
        {altered && (
          <div className={css.original}>
            {altered.originalId && <Thumb id={altered.originalId} sizes="12rem" alt={words.original} />}
            <Chooser
              label={altered.originalId ? words.changeOriginal : words.addOriginal}
              accept="image/*"
              disabled={busy}
              onFiles={async (files) => {
                const [kept] = await upload(files.slice(0, 1), "photo");
                if (kept) onEdit({ ...edit, altered: { ...edit.altered, [item.id]: { ...altered, originalId: kept.id } } });
              }}
            />
            <p className="soft">{words.originalHint}</p>
          </div>
        )}
        <p className={css.choices}>
          <button type="button" className={css.second} onClick={done}>
            {words.done}
          </button>
          {own && (
            <button type="button" className={css.small} onClick={remove}>
              {t.remove}
            </button>
          )}
        </p>
      </div>
    </div>
  );
}

/** The browser's own file chooser behind a button of ours. */
export function Chooser({ label, accept, multiple, disabled, onFiles }: { label: string; accept: string; multiple?: boolean; disabled?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <label className={css.chooser} data-disabled={disabled || undefined}>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <span>{label}</span>
    </label>
  );
}
