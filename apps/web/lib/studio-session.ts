import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * A simple lock until stage 3, when Adam gets an account of his own with two-factor sign-in. Without a long key
 * in STUDIO_KEY the Studio does not exist.
 */
const COOKIE = "studio";
const HOURS = 8;
const key = () => (process.env.STUDIO_KEY && process.env.STUDIO_KEY.length >= 24 ? process.env.STUDIO_KEY : undefined);
export const studioExists = () => !!key();

const sign = (text: string, secret: string) => createHmac("sha256", secret).update(text).digest("base64url");
export const sameSecret = (a: string, b: string) => timingSafeEqual(createHmac("sha256", "compare").update(a).digest(), createHmac("sha256", "compare").update(b).digest());

let wrong: number[] = [];
export async function openSession(given: unknown): Promise<"open" | "wrong" | "wait"> {
  const secret = key();
  wrong = wrong.filter((t) => t > Date.now() - 10 * 60_000);
  if (wrong.length >= 10) return "wait";
  if (!secret || typeof given !== "string" || !sameSecret(given, secret)) {
    wrong.push(Date.now());
    return "wrong";
  }
  const until = String(Date.now() + HOURS * 3_600_000);
  (await cookies()).set(COOKIE, `${until}.${sign(until, secret)}`, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: HOURS * 3600 });
  return "open";
}
export const closeSession = async () => void (await cookies()).delete({ name: COOKIE, path: "/" });

export async function hasSession(): Promise<boolean> {
  const secret = key();
  const [until, signature] = (await cookies()).get(COOKIE)?.value.split(".") ?? [];
  return !!secret && !!until && !!signature && Number(until) > Date.now() && sameSecret(signature, sign(until, secret));
}
