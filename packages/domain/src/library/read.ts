/** What comes in over the network is read field by field. Anything unknown stops the whole command. */
export class InputError extends Error {
  override name = "InputError";
}

export type Reader<T> = (value: unknown, path: string) => T;
export const fail = (path: string): never => {
  throw new InputError(path);
};
export const text =
  (max: number): Reader<string> =>
  (v, p) =>
    typeof v === "string" && v.length <= max ? v : fail(p);
export const number =
  (min: number, max: number): Reader<number> =>
  (v, p) =>
    typeof v === "number" && v >= min && v <= max ? v : fail(p);
export const flag: Reader<boolean> = (v, p) => (typeof v === "boolean" ? v : fail(p));
export const oneOf =
  <const T extends string>(...all: T[]): Reader<T> =>
  (v, p) =>
    all.includes(v as T) ? (v as T) : fail(p);
export const list =
  <T>(of: Reader<T>, max = 200): Reader<T[]> =>
  (v, p) =>
    Array.isArray(v) && v.length <= max ? v.map((x, i) => of(x, `${p}.${i}`)) : fail(p);
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const map =
  <T>(of: Reader<T>, max = 500): Reader<Record<string, T>> =>
  (v, p) =>
    isRecord(v) && Object.keys(v).length <= max ? Object.fromEntries(Object.entries(v).map(([k, x]) => [text(4000)(k, p), of(x, `${p}.${k}`)])) : fail(p);
type Shape = Record<string, Reader<unknown>>;
type Read<S extends Shape> = { [K in keyof S]?: ReturnType<S[K]> };
/** `need` names the fields that must be there. */
export const object =
  <S extends Shape, N extends keyof S & string>(shape: S, need: N[]): Reader<Read<S> & { [K in N]: ReturnType<S[K]> }> =>
  (v, p) => {
    if (!isRecord(v)) return fail(p);
    for (const key of need) if (v[key] === undefined) fail(`${p}.${key}`);
    return Object.fromEntries(
      Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : [[k, (Object.hasOwn(shape, k) ? shape[k]! : fail(`${p}.${k}`))(x, `${p}.${k}`)]])),
    ) as Read<S> & { [K in N]: ReturnType<S[K]> };
  };

/** Text that says something once the spaces around it are gone. */
export const filled =
  (max: number): Reader<string> =>
  (v, p) =>
    text(max)(v, p).trim() || fail(p);
/** A day and nothing more, as a date field gives it. */
export const readDay: Reader<string> = (v, p) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : fail(p));
/** The name of a file that belongs to a person. */
export const readFile: Reader<string> = (v, p) => (typeof v === "string" && /^[\w-]{1,80}$/.test(v) ? v : fail(p));
export const id: Reader<string> = (v, p) => (typeof v === "string" && /^[\w-]{1,80}$/.test(v) ? v : fail(p));
export const when: Reader<string> = (v, p) => (typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v)) ? v : fail(p));
