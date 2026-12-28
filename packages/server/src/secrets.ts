import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

/** Different jobs get different keys, all from the one secret of the installation. */
const derive = (secret: string, use: string) => Buffer.from(hkdfSync("sha256", secret, "ljuset-hemma", use, 32));
const equal = (a: Buffer, b: Buffer) => a.length === b.length && timingSafeEqual(a, b);
export const sameSecret = (a: string, b: string) => equal(createHmac("sha256", "compare").update(a).digest(), createHmac("sha256", "compare").update(b).digest());

/** A text that says who made it, for whom and until when. Used for the personal links to documents. */
export function seal(secret: string, text: string, until: number): string {
  const body = Buffer.from(`${until}.${text}`).toString("base64url");
  return `${body}.${createHmac("sha256", derive(secret, "links")).update(body).digest("base64url")}`;
}
export function unseal(secret: string, sealed: string, now = Date.now()): { text: string; expired: boolean } | undefined {
  const [body = "", mark = ""] = sealed.split(".");
  if (!equal(Buffer.from(mark, "base64url"), createHmac("sha256", derive(secret, "links")).update(body).digest())) return undefined;
  const plain = Buffer.from(body, "base64url").toString();
  const dot = plain.indexOf(".");
  return { text: plain.slice(dot + 1), expired: Number(plain.slice(0, dot)) <= now };
}

function lock(secret: string, use: string, bytes: Uint8Array): [iv: Buffer, tag: Buffer, body: Buffer] {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derive(secret, use), iv);
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return [iv, cipher.getAuthTag(), body];
}
function unlock(secret: string, use: string, iv: Uint8Array, tag: Uint8Array, body: Uint8Array): Buffer {
  const plain = createDecipheriv("aes-256-gcm", derive(secret, use), iv, { authTagLength: 16 }).setAuthTag(tag);
  return Buffer.concat([plain.update(body), plain.final()]);
}
/** Throws when the key is another one, or when a single bit has been changed. */
export const encryptBytes = (secret: string, use: string, bytes: Uint8Array) => Buffer.concat(lock(secret, use, bytes));
export const decryptBytes = (secret: string, use: string, sealed: Uint8Array) => unlock(secret, use, sealed.subarray(0, 12), sealed.subarray(12, 28), sealed.subarray(28));
/** The same bytes always get the same mark, and it tells nothing about them to someone without the secret. */
export const markOf = (secret: string, use: string, bytes: Uint8Array) => createHmac("sha256", derive(secret, use)).update(bytes).digest("hex");

export const encrypt = (secret: string, text: string): string => lock(secret, "second-factor", Buffer.from(text, "utf8")).map((b) => b.toString("base64url")).join(".");
export function decrypt(secret: string, sealed: string): string {
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64url"));
  return unlock(secret, "second-factor", iv!, tag!, body!).toString("utf8");
}

/* ---- One-time codes from an authenticator app, RFC 6238: six digits, thirty seconds, SHA-1. ---- */

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function newTotpSecret(): string {
  return Array.from(randomBytes(32), (b) => BASE32[b & 31]).join("");
}
function fromBase32(text: string): Buffer {
  let bits = "";
  for (const c of text) bits += BASE32.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}
export function totp(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", fromBase32(secret)).update(counter).digest();
  const at = mac.at(-1)! & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
export const stepAt = (ms: number) => Math.floor(ms / 30_000);
/** The step a code belongs to, one step early or late included, and never one that has been used. */
export function matchTotp(secret: string, code: string, lastStep: number, now = Date.now()): number | undefined {
  const given = code.replace(/\s/g, "");
  return [0, -1, 1].map((d) => stepAt(now) + d).find((step) => step > lastStep && sameSecret(totp(secret, step), given));
}
