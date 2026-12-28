import { APPEARANCE_KEY } from "../../lib/light-script";
import { partsIn, words, type Opens } from "./texts";
import { clear, put } from "./vault";

/** The page behind the lock: what there is to go through, ticks, notes to copy, and the way out. */
declare global {
  interface Window {
    OPENS: Opens;
  }
}
const KEPT = "ljuset.review.v1";
const VIEW = "ljuset.view.v1";
interface Kept {
  locale?: "sv" | "en";
  done: string[];
  notes: Record<string, string>;
}
const kept: Kept = { done: [], notes: {}, ...(JSON.parse(localStorage.getItem(KEPT) ?? "{}") as Partial<Kept>) };
const keep = () => localStorage.setItem(KEPT, JSON.stringify(kept));

type Child = Node | string | undefined | false;
interface Props {
  class?: string;
  id?: string;
  type?: string;
  href?: string;
  lang?: string;
  role?: string;
  rows?: number;
  value?: string;
  checked?: boolean;
  htmlFor?: string;
  ariaLabel?: string;
  onclick?: () => void;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, { class: className, ...rest }: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  Object.assign(made, rest, className ? { className } : {});
  made.append(...children.filter((c) => c !== undefined && c !== false));
  return made;
}
/** Asks before something is lost. */
function asking(button: string, about: string, yes: string, no: string, work: () => Promise<unknown>) {
  const dialog = el("dialog", { class: "ask" });
  const text = el("p", { id: `om-${button.replaceAll(" ", "-")}` }, about);
  dialog.setAttribute("aria-labelledby", text.id);
  dialog.append(text, el("div", { class: "row" }, el("button", { type: "button", class: "action", onclick: () => void work() }, yes), el("button", { type: "button", class: "quiet", onclick: () => dialog.close() }, no)));
  return el("div", {}, el("button", { type: "button", class: "quiet", onclick: () => dialog.showModal() }, button), dialog);
}

function draw() {
  const locale = kept.locale ?? "sv";
  const t = words[locale];
  const parts = partsIn(locale, window.OPENS);
  const all = parts.flatMap((p) => p.steps);
  document.documentElement.lang = locale;
  document.title = `${t.title}, Ljuset hemma`;

  const count = el("p", { class: "count", role: "status" });
  const tell = () => (count.textContent = t.done(all.filter((s) => kept.done.includes(s.id)).length, all.length));
  tell();
  const dark = () => ["dusk", "night"].includes(document.documentElement.dataset.light ?? "");
  const light = el("button", { type: "button", class: "quiet" }, dark() ? t.light : t.dark);
  light.onclick = () => {
    const next = dark() ? "light" : "dark";
    localStorage.setItem(APPEARANCE_KEY, next);
    document.documentElement.dataset.light = next === "light" ? "day" : "night";
    light.textContent = dark() ? t.light : t.dark;
  };
  const language = el("button", { type: "button", class: "quiet", lang: locale === "sv" ? "en" : "sv" }, t.other);
  language.onclick = () => {
    kept.locale = locale === "sv" ? "en" : "sv";
    keep();
    draw();
    document.querySelector<HTMLElement>("header button")?.focus();
  };

  const section = (part: (typeof parts)[number]) => {
    const heading = el("h2", { id: part.id }, part.title);
    const list = el(
      "ul",
      {},
      ...part.steps.map((s) => {
        const box = el("input", { type: "checkbox", checked: kept.done.includes(s.id), ariaLabel: t.seen(s.name) });
        box.onchange = () => {
          kept.done = box.checked ? [...kept.done, s.id] : kept.done.filter((d) => d !== s.id);
          keep();
          tell();
        };
        const link = el("a", { href: s.to }, s.name);
        // The portal remembers whose eyes it was last seen with, so that is said before it opens.
        link.onclick = () => {
          if (s.eyes !== undefined) sessionStorage.setItem(VIEW, s.eyes);
        };
        return el("li", {}, el("label", { class: "tick" }, box), el("div", {}, link, el("p", { class: "soft" }, s.what)));
      }),
    );
    const note = el("textarea", { id: `not-${part.id}`, rows: 2, value: kept.notes[part.id] ?? "" });
    note.oninput = () => {
      kept.notes[part.id] = note.value;
      keep();
    };
    const made = el("section", {}, el("div", { class: "head" }, heading, el("p", { class: "soft" }, part.about)), el("div", {}, list, el("label", { htmlFor: note.id, class: "note" }, t.note), note));
    made.setAttribute("aria-labelledby", part.id);
    return made;
  };

  const said = el("p", { role: "status", class: "said" });
  const copy = el("button", { type: "button", class: "action" }, t.copy);
  copy.onclick = async () => {
    const text = parts.flatMap((p) => (kept.notes[p.id]?.trim() ? [`${p.title}\n${kept.notes[p.id]!.trim()}`] : [])).join("\n\n");
    said.textContent = !text ? t.empty : await navigator.clipboard.writeText(text).then(() => t.copied, () => t.notCopied);
  };

  document.body.replaceChildren(
    el("header", { class: "wrap top" }, el("span", { class: "brand" }, "Ljuset hemma"), el("div", { class: "row" }, language, light)),
    el(
      "main",
      { class: "wrap" },
      el("div", { class: "open" }, el("h1", {}, t.title), el("p", { class: "lead" }, t.lead), el("p", { class: "soft" }, t.safe), count),
      ...parts.map(section),
      el("div", { class: "copy" }, copy, said),
      el(
        "section",
        {},
        el("div", { class: "head" }, el("h2", {}, t.afterTitle)),
        el(
          "div",
          {},
          el("ul", { class: "plain" }, ...t.after.map((a) => el("li", {}, a))),
          el(
            "div",
            { class: "row last" },
            window.OPENS.costs !== undefined && el("a", { class: "quiet", href: window.OPENS.costs }, t.costs),
            asking(t.restart, t.restartAsk, t.restartYes, t.no, async () => {
              for (const name of Object.keys(localStorage)) if (/^(ljuset|app)\./.test(name) && name !== APPEARANCE_KEY) localStorage.removeItem(name);
              sessionStorage.removeItem(VIEW);
              await Promise.all([clear("rows"), clear("blobs"), put("kept", "rows", "")]);
              location.reload();
            }),
            asking(t.lock, t.lockAsk, t.lockYes, t.no, async () => {
              await put("kept", "key", "");
              location.replace("../");
            }),
          ),
        ),
      ),
    ),
  );
}
draw();
