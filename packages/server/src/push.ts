import { createSign, sign } from "node:crypto";
import { connect as connectHttp2, type ClientHttp2Session } from "node:http2";
import type { MessageKind } from "@ljuset/domain";
import type { Db } from "./db";
import type { Phone } from "./door";

/**
 * Tells the app something, straight to Apple's and Google's own services with nobody in between. What is sent is a line
 * for the lock screen and the page to open. It never says which home, who has written or what.
 */
export interface Push {
  title: string;
  body: string;
  /** The page in the app, as on the web. */
  url: string;
}
export type Told = "ok" | "gone" | "failed";
export interface PushSender {
  tell(phone: Phone, push: Push): Promise<Told>;
  close(): void;
}

const base64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const TIMEOUT = 10_000;
/** The services want a new pass at least every hour, and not a new one for each message. */
function renewed(minutes: number, make: () => Promise<string> | string) {
  let kept: { at: number; pass: Promise<string> } | undefined;
  return () => {
    if (!kept || Date.now() - kept.at > minutes * 60_000) {
      const pass = Promise.resolve(make());
      kept = { at: Date.now(), pass };
      pass.catch(() => (kept = undefined));
    }
    return kept.pass;
  };
}

export interface AppleKey {
  /** The contents of the .p8 file. */
  key: string;
  keyId: string;
  teamId: string;
  appId: string;
  origin?: string;
}
export function applePush({ key, keyId, teamId, appId, origin = "https://api.push.apple.com" }: AppleKey): PushSender {
  const pass = renewed(40, () => {
    const body = `${base64({ alg: "ES256", kid: keyId })}.${base64({ iss: teamId, iat: Math.floor(Date.now() / 1000) })}`;
    return `${body}.${sign("sha256", Buffer.from(body), { key, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
  });
  let line: ClientHttp2Session | undefined;
  const open = () => {
    if (!line || line.closed || line.destroyed) {
      line = connectHttp2(origin);
      line.on("error", () => {});
      line.unref();
    }
    return line;
  };
  return {
    async tell({ token }, { title, body, url }) {
      const headers = { ":method": "POST", ":path": `/3/device/${token}`, authorization: `bearer ${await pass()}`, "apns-topic": appId, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 12 * 3600) };
      return new Promise<Told>((done) => {
        const request = open().request(headers);
        let status = 0;
        let said = "";
        request.setTimeout(TIMEOUT, () => request.close());
        request.on("response", (h) => (status = Number(h[":status"])));
        request.on("data", (part: Buffer) => (said += part.toString()));
        request.on("error", () => done("failed"));
        request.on("close", () => done(status === 200 ? "ok" : status === 410 || (status === 400 && said.includes("BadDeviceToken")) ? "gone" : "failed"));
        request.end(JSON.stringify({ aps: { alert: { title, body }, sound: "default" }, url }));
      });
    },
    close: () => line?.close(),
  };
}

export interface GoogleKey {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}
export function googlePush({ project_id, client_email, private_key, token_uri = "https://oauth2.googleapis.com/token" }: GoogleKey, origin = "https://fcm.googleapis.com"): PushSender {
  const pass = renewed(50, async () => {
    const now = Math.floor(Date.now() / 1000);
    const body = `${base64({ alg: "RS256", typ: "JWT" })}.${base64({ iss: client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: token_uri, iat: now, exp: now + 3600 })}`;
    const assertion = `${body}.${createSign("RSA-SHA256").update(body).sign(private_key).toString("base64url")}`;
    const res = await fetch(token_uri, { method: "POST", body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }), signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) throw new Error(`Google said ${res.status} to the sender's key`);
    return ((await res.json()) as { access_token: string }).access_token;
  });
  return {
    async tell({ token }, { title, body, url }) {
      try {
        const res = await fetch(`${origin}/v1/projects/${project_id}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${await pass()}`, "content-type": "application/json" },
          body: JSON.stringify({ message: { token, notification: { title, body }, data: { url }, android: { priority: "HIGH", ttl: "43200s", notification: { channel_id: "adam" } } } }),
          signal: AbortSignal.timeout(TIMEOUT),
        });
        if (res.ok) return "ok";
        return res.status === 404 && (await res.text()).includes("UNREGISTERED") ? "gone" : "failed";
      } catch {
        return "failed";
      }
    },
    close: () => {},
  };
}

/** The senders there are keys for. Without any, the notices wait in the Studio's list and go nowhere. */
export function pushSenders(env: Record<string, string | undefined>): Partial<Record<Phone["platform"], PushSender>> {
  const { APNS_KEY, APNS_KEY_ID, APPLE_TEAM_ID, APP_ID, FCM_KEY } = env;
  return {
    ...(APNS_KEY && APNS_KEY_ID && APPLE_TEAM_ID && APP_ID ? { ios: applePush({ key: APNS_KEY.replace(/\\n/g, "\n"), keyId: APNS_KEY_ID, teamId: APPLE_TEAM_ID, appId: APP_ID, origin: env.APNS_ORIGIN || undefined }) } : {}),
    ...(FCM_KEY ? { android: googlePush(JSON.parse(FCM_KEY) as GoogleKey, env.FCM_ORIGIN || undefined) } : {}),
  };
}

/** Sends what waits for the app. Gives back how many were told. */
export async function sendPushes(db: Db, senders: ReturnType<typeof pushSenders>, words: (kind: MessageKind, language: "sv" | "en") => Push): Promise<number> {
  if (!senders.ios && !senders.android) return 0;
  const due = await db.as("portal_sender", (q) => q<{ id: string; kind: MessageKind; language: "sv" | "en"; phones: Phone[] }>("select * from portal.take_pushes(100)"));
  const told = await Promise.all(
    due.map(async ({ id, kind, language, phones }) => {
      const push = words(kind, language);
      const results = await Promise.all(phones.map(async (p) => ({ p, told: (await senders[p.platform]?.tell(p, push)) ?? ("failed" as const) })));
      await db.as("portal_sender", async (q) => {
        for (const { p } of results.filter((r) => r.told === "gone")) await q("select portal.drop_device($1)", [p.token]);
        // It is tried again as long as it is news, unless some phone has shown it already.
        if (results.some((r) => r.told === "failed") && !results.some((r) => r.told === "ok")) await q("select portal.give_back_push($1)", [id]);
      });
      return results.some((r) => r.told === "ok");
    }),
  );
  return told.filter(Boolean).length;
}

/** How an Android app names itself when it answers for a passkey, from the fingerprint of the key it is signed with. */
export const androidOrigins = (fingerprints?: string): string[] => fingerprintsOf(fingerprints).map((f) => `android:apk-key-hash:${Buffer.from(f.replaceAll(":", ""), "hex").toString("base64url")}`);
export const fingerprintsOf = (text = ""): string[] => text.split(",").map((f) => f.trim().toUpperCase()).filter((f) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f));
