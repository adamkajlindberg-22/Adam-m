"use client";
import { useMemo } from "react";
import { sunDay, sunPosition } from "@ljuset/domain";
import { holdSun, releaseSun, spreadAppearance, useLight } from "@/lib/light-store";
import { useWords } from "@/lib/words";
import css from "./DayArc.module.css";

const W = 1440;
const H = 132;
const HORIZON = 62;
/** Pixels per degree. In December the sun barely clears the line, in June it fills the frame. */
const K = 1.05;
const y = (altitude: number) => HORIZON - altitude * K;

/** Today's sun over Stockholm, drawn to scale. Drag it to see the portal in another light. */
export function DayArc({ onTouch }: { onTouch?: () => void }) {
  const { say, format } = useWords();
  const light = useLight();
  const day = light?.day;
  const curve = useMemo(() => {
    if (day === undefined) return undefined;
    const at = (m: number) => sunPosition(new Date(day + m * 60_000)).altitude;
    const points = Array.from({ length: 97 }, (_, i) => `${((i / 96) * W).toFixed(1)} ${y(at(i * 15)).toFixed(1)}`);
    return { path: `M${points.join("L")}`, at, sun: sunDay(new Date(day + 12 * 3_600_000)) };
  }, [day]);

  if (!light || !curve) return <div className={css.arc} aria-hidden="true" />;

  const time = format.time(new Date(light.day + light.minutes * 60_000));
  const now = light.day + light.minutes * 60_000;
  const { sunrise, sunset } = curve.sun;
  const next =
    sunrise && now < sunrise.getTime()
      ? say.light.rises(format.time(sunrise))
      : sunset && now < sunset.getTime()
        ? say.light.sets(format.time(sunset))
        : sunset && say.light.setAt(format.time(sunset));
  const altitude = curve.at(light.minutes);

  return (
    <div className={css.arc}>
      <div className={css.sky}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2={W} y1={HORIZON} y2={HORIZON} className={css.horizon} />
          <path d={curve.path} className={css.curve} />
        </svg>
        <input
          id="solen"
          type="range"
          min={0}
          max={1435}
          step={5}
          value={Math.min(1435, light.minutes)}
          aria-label={say.light.control}
          aria-valuetext={`${time}, ${say.light.names[light.sun]}`}
          onPointerDown={onTouch}
          onFocus={onTouch}
          onChange={(e) => holdSun(Number(e.target.value))}
        />
        <span className={css.sun} data-up={altitude > -0.8} style={{ left: `${(light.minutes / 1440) * 100}%`, top: `${(y(altitude) / H) * 100}%` }} />
      </div>
      <p className={css.words}>
        <span>{light.chosen || light.appearance === "auto" ? say.light.now(time, say.light.names[light.sun]) : say.light.fixed(time, say.light.names[light.sun], light.appearance)}</span>
        {light.chosen ? (
          <button type="button" className="quiet" onClick={releaseSun}>
            {say.light.back}
          </button>
        ) : light.appearance !== "auto" ? (
          <button type="button" className="quiet" onClick={(e) => spreadAppearance("auto", e.currentTarget)}>
            {say.light.follow}
          </button>
        ) : (
          <span>{next}</span>
        )}
      </p>
    </div>
  );
}
