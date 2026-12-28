import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { createHash } from "node:crypto";
import { endSession, readSession, worksHere, type Session, type Site } from "@ljuset/server";
import { database } from "./server";

/**
 * Who is asking. The cookie holds a random word and nothing else; the rest lies in the database, where a session
 * can be ended at once. `who` only tells the pages which link to show in the header and gives no right to anything.
 */
const COOKIE = "session";
const HINT = "who";
const long = (value?: string) => (value && value.length >= 24 ? value : undefined);
export const portalSecret = () => long(process.env.PORTAL_SECRET);
export const studioKey = () => long(process.env.STUDIO_KEY);
/** Without a database and long secrets there is no Studio, no clients and nothing to sign in to. */
export const hasAccounts = () => !!database() && !!portalSecret();
export const studioExists = () => hasAccounts() && !!studioKey();

export const currentSession = cache(async (): Promise<Session | undefined> => {
  const token = (await cookies()).get(COOKIE)?.value;
  const db = database();
  return token && db ? readSession(db, token) : undefined;
});
/** Adam or an assistant who has shown two things: something they know or hold, and a passkey or a code from the phone. */
export async function staffSession(): Promise<Session | undefined> {
  const session = await currentSession();
  return session && worksHere(session) && session.level === 2 ? session : undefined;
}

export async function keepSession(token: string, staff: boolean) {
  const jar = await cookies();
  // Lax, so that a link from an e-mail finds the client signed in. Every change asks for a request a foreign site cannot make.
  const shared = { sameSite: "lax", secure: process.env.NODE_ENV === "production" && !process.env.PLAIN_HTTP, path: "/", ...(staff ? {} : { maxAge: 60 * 24 * 3600 }) } as const;
  jar.set(COOKIE, token, { ...shared, httpOnly: true });
  jar.set(HINT, staff ? "staff" : "client", shared);
}
export async function dropSession() {
  const session = await currentSession();
  if (session) await endSession(database()!, session.id);
  const jar = await cookies();
  for (const name of [COOKIE, HINT]) jar.delete({ name, path: "/" });
}

/** SITE_URL on the real site. Without it the address the browser used. */
export async function site(): Promise<Site> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  const { origin, hostname } = new URL(process.env.SITE_URL || `${proto}://${host}`);
  return { origin, id: hostname };
}
/** Where a request comes from, only to count tries. The address itself is never kept. */
export async function caller(): Promise<string> {
  const h = await headers();
  const address = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? "unknown";
  return createHash("sha256").update(`${portalSecret()}${address}`).digest("base64url").slice(0, 16);
}
/** What the list of signed-in devices shows. A few plain words, never the whole signature of the browser. */
export async function device(): Promise<string> {
  const agent = (await headers()).get("user-agent") ?? "";
  const on = [/iPhone/, /iPad/, /Android/, /Mac OS/, /Windows/, /Linux/].map((r) => r.exec(agent)?.[0]).find(Boolean)?.replace("Mac OS", "Mac");
  const by = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : undefined;
  return [on, by].filter(Boolean).join(", ") || "?";
}
