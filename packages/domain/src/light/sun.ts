/**
 * Solar position after Meeus, "Astronomical Algorithms", low-precision form.
 * Good to about 0.01 degrees, far better than any window in a floor plan.
 */
const RAD = Math.PI / 180;

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface SunPosition {
  /** Degrees above the horizon, geometric (no refraction). */
  altitude: number;
  /** Compass bearing in degrees, clockwise from north. */
  bearing: number;
}

export const STOCKHOLM: GeoPoint = { lat: 59.3293, lng: 18.0686 };

function julianCentury(date: Date): number {
  return (date.getTime() / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
}

function solar(t: number) {
  const l0 = (280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360;
  const m = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const declination = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const equationOfTime =
    (4 / RAD) *
    (y * Math.sin(2 * l0 * RAD) -
      2 * e * Math.sin(m * RAD) +
      4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
      0.5 * y * y * Math.sin(4 * l0 * RAD) -
      1.25 * e * e * Math.sin(2 * m * RAD));
  return { declination, equationOfTime };
}

export function sunPosition(date: Date, at: GeoPoint = STOCKHOLM): SunPosition {
  const { declination, equationOfTime } = solar(julianCentury(date));
  const utcMinutes = (date.getTime() % 86_400_000) / 60_000;
  const solarMinutes = (((utcMinutes + equationOfTime + 4 * at.lng) % 1440) + 1440) % 1440;
  const hourAngle = (solarMinutes / 4 - 180) * RAD;
  const lat = at.lat * RAD;
  const dec = declination * RAD;
  const sinAlt = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(hourAngle);
  const altitude = Math.asin(Math.min(1, Math.max(-1, sinAlt)));
  const bearing = Math.atan2(
    -Math.sin(hourAngle),
    Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(hourAngle),
  );
  return { altitude: altitude / RAD, bearing: ((bearing / RAD) % 360 + 360) % 360 };
}

export interface SunDay {
  /** Upper limb touches the horizon, refraction included (-0.833 degrees). */
  sunrise: Date | null;
  sunset: Date | null;
  noon: Date;
  noonAltitude: number;
}

/** Sunrise, solar noon and sunset for the local calendar day that contains `date`. */
export function sunDay(date: Date, at: GeoPoint = STOCKHOLM, timeZone = "Europe/Stockholm"): SunDay {
  const midnight = startOfDay(date, timeZone);
  let noon = new Date(midnight.getTime() + 12 * 3_600_000);
  for (let i = 0; i < 3; i++) {
    const { equationOfTime } = solar(julianCentury(noon));
    const utcNoonMinutes = 720 - 4 * at.lng - equationOfTime;
    const day = Math.floor((midnight.getTime() + 12 * 3_600_000) / 86_400_000) * 86_400_000;
    noon = new Date(day + utcNoonMinutes * 60_000);
  }
  const cross = (from: Date, to: Date, rising: boolean): Date | null => {
    const above = (ms: number) => sunPosition(new Date(ms), at).altitude > -0.833;
    let lo = from.getTime();
    let hi = to.getTime();
    if (above(lo) === above(hi)) return null;
    while (hi - lo > 1000) {
      const mid = (lo + hi) / 2;
      if (above(mid) === rising) hi = mid;
      else lo = mid;
    }
    return new Date(hi);
  };
  const half = 12 * 3_600_000;
  return {
    sunrise: cross(new Date(noon.getTime() - half), noon, true),
    sunset: cross(noon, new Date(noon.getTime() + half), false),
    noon,
    noonAltitude: sunPosition(noon, at).altitude,
  };
}

/** Making a clock takes far longer than reading it, and a page reads it hundreds of times. */
const clocks = new Map<string, Intl.DateTimeFormat>();
const clockIn = (timeZone: string) => {
  const clock = clocks.get(timeZone) ?? new Intl.DateTimeFormat("en-GB", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  });
  clocks.set(timeZone, clock);
  return clock;
};

/** Local wall-clock parts, independent of the time zone the device happens to be in. */
export function zonedParts(date: Date, timeZone = "Europe/Stockholm") {
  const p = Object.fromEntries(clockIn(timeZone).formatToParts(date).map((x) => [x.type, Number(x.value)]));
  return { year: p.year!, month: p.month!, day: p.day!, hour: p.hour!, minute: p.minute!, second: p.second! };
}

/** The instant when the wall clock in `timeZone` shows the given local time. */
export function zonedTime(year: number, month: number, day: number, minutes = 0, timeZone = "Europe/Stockholm"): Date {
  const wanted = Date.UTC(year, month - 1, day, 0, minutes);
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(guess), timeZone);
    guess += wanted - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  }
  return new Date(guess);
}

export function startOfDay(date: Date, timeZone = "Europe/Stockholm"): Date {
  const p = zonedParts(date, timeZone);
  return zonedTime(p.year, p.month, p.day, 0, timeZone);
}
