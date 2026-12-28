"use client";
import { useId } from "react";
import { isDark, spreadAppearance, useLight } from "@/lib/light-store";
import { useWords } from "@/lib/words";
import { Icon } from "./Icon";
import css from "./Appearance.module.css";

/** One press between light and dark. Which symbol shows is decided in CSS, so it is right from the first paint. */
export function AppearanceButton() {
  const { say } = useWords();
  const light = useLight();
  const dark = !!light && isDark(light);
  return (
    <button type="button" className={css.button} aria-label={!light ? say.appearance.title : dark ? say.appearance.toLight : say.appearance.toDark} onClick={(e) => spreadAppearance(dark ? "light" : "dark", e.currentTarget)}>
      <span className={css.sun}>
        <Icon name="sun" />
      </span>
      <span className={css.moon}>
        <Icon name="moon" />
      </span>
    </button>
  );
}

/** The full choice, with the daylight that the portal follows until told otherwise. */
export function AppearanceChoice() {
  const { say } = useWords();
  const name = useId();
  const chosen = useLight()?.appearance;
  return (
    <fieldset className={css.choice}>
      <legend>{say.appearance.title}</legend>
      {(["light", "dark", "auto"] as const).map((a) => (
        <label key={a}>
          <input type="radio" name={name} checked={chosen === a} onChange={(e) => spreadAppearance(a, e.currentTarget.parentElement!)} />
          <span>{say.appearance[a]}</span>
        </label>
      ))}
    </fieldset>
  );
}
