"use client";
import { useId, useMemo, useState } from "react";
import { startOfDay, sunDay, sunPosition, zonedParts } from "@ljuset/domain";
import { format, sv } from "@ljuset/i18n";
import css from "./SunPath.module.css";

const t = sv.home.place.sun;
const R = 100;
/** Looking down at the house: the edge is the horizon, the middle is straight above. North is up. */
const spot = (azimuth: number, altitude: number): [number, number] => {
  const r = R * (1 - Math.max(-6, altitude) / 90);
  const a = (azimuth * Math.PI) / 180;
  return [r * Math.sin(a), -r * Math.cos(a)];
};

export function SunPath({ position, now }: { position: { lat: number; lng: number }; now: string }) {
  const id = useId();
  const start = useMemo(() => {
    const d = new Date(now);
    const p = zonedParts(d);
    return { year: p.year, day: Math.round((Date.UTC(p.year, p.month - 1, p.day) - Date.UTC(p.year, 0, 1)) / 864e5) };
  }, [now]);
  const [day, setDay] = useState(start.day);
  const [minutes, setMinutes] = useState(12 * 60);

  const noon = useMemo(() => new Date(Date.UTC(start.year, 0, 1 + day, 11)), [start.year, day]);
  const midnight = startOfDay(noon).getTime();
  const { path, sun } = useMemo(() => {
    const points: string[] = [];
    for (let m = 0; m < 1440; m += 10) {
      const p = sunPosition(new Date(midnight + m * 60_000), position);
      if (p.altitude > -0.8) points.push(spot(p.bearing, p.altitude).map((v) => v.toFixed(1)).join(" "));
    }
    return { path: points.length ? `M${points.join("L")}` : "", sun: sunDay(noon, position) };
  }, [midnight, noon, position]);

  const at = new Date(midnight + minutes * 60_000);
  const p = sunPosition(at, position);
  const [x, y] = spot(p.bearing, p.altitude);
  const up = p.altitude > -0.8;
  const from = t.directions[Math.round(p.bearing / 45) % 8]!;

  return (
    <div className={css.sun}>
      <svg viewBox="-128 -122 256 244" role="img" aria-label={sun.sunrise && sun.sunset ? t.text(format.time(sun.sunrise), format.time(sun.sunset)) : t.title}>
        <circle r={R} className={css.edge} />
        <circle r={R * (2 / 3)} className={css.ring} />
        <circle r={R / 3} className={css.ring} />
        {["N", "Ö", "S", "V"].map((c, i) => (
          <text key={c} x={[0, 114, 0, -114][i]} y={[-107, 5, 118, 5][i]} textAnchor="middle">
            {c}
          </text>
        ))}
        <path d={path} className={css.path} />
        {up && <line x1="0" y1="0" x2={x} y2={y} className={css.ray} />}
        <rect x="-6" y="-6" width="12" height="12" className={css.house} />
        <circle cx={x} cy={y} r="8" className={css.disc} data-up={up} />
      </svg>
      <div className={css.controls}>
        <h3>{t.title}</h3>
        <p aria-live="polite">{up ? t.above(String(Math.max(0, Math.round(p.altitude))), from) : t.below}</p>
        <div>
          <label htmlFor={`${id}-time`}>{t.time}</label>
          <output htmlFor={`${id}-time`}>{format.time(at)}</output>
          <input id={`${id}-time`} type="range" min={0} max={1435} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-valuetext={format.time(at)} />
        </div>
        <div>
          <label htmlFor={`${id}-day`}>{t.day}</label>
          <output htmlFor={`${id}-day`}>{format.date(noon).replace(/ \d{4}$/, "")}</output>
          <input id={`${id}-day`} type="range" min={0} max={364} value={day} onChange={(e) => setDay(Number(e.target.value))} aria-valuetext={format.date(noon).replace(/ \d{4}$/, "")} />
        </div>
        {sun.sunrise && sun.sunset && <p>{t.text(format.time(sun.sunrise), format.time(sun.sunset))}</p>}
        <p className="soft">{t.note}</p>
      </div>
    </div>
  );
}
