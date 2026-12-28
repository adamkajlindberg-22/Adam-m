import { generateKeyPairSync, verify } from "node:crypto";
import { createServer } from "node:http";
import { createServer as createHttp2, type ServerHttp2Stream } from "node:http2";
import type { AddressInfo, Server } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buyersLike, hashCode, newCode, type MessageKind, type StaffCommand } from "@ljuset/domain";
import {
  androidOrigins, applePush, dropPhone, endSession, fingerprintsOf, googlePush, keepPhone, openCircle, openOwn, pushSenders, readPhone, readSession, runClient, runStaff, sendPushes, useKey,
  closeReviewer, openReviewer, REVIEWER,
  type Phone, type PushSender, type Role, type Session, type Told,
} from "../src/index";
import { testDb } from "./setup";

let db: Awaited<ReturnType<typeof testDb>>;
const adam = (command: StaffCommand) => runStaff(db, "adam", command);
const ALL = { room: ["push"], answer: ["push"], viewing: ["push"], preview: ["push"], match: ["push"], sale: ["push"], reminder: ["push"] } as const;
const iphone = (n: number): Phone => ({ platform: "ios", token: String(n).repeat(64) });
const android = (n: number): Phone => ({ platform: "android", token: `fcm-${String(n).repeat(40)}` });
const words = (kind: MessageKind, language: string) => ({ title: `${kind} ${language}`, body: "", url: "/mitt-rum" });

async function person(id: string, again = false): Promise<Session> {
  const code = newCode();
  await adam({ do: "invite", id, role: "member", contact: { name: `Test ${id}`, email: `${id}@example.test`, language: "sv" }, homes: [], key: { id: `key-${id}`, hash: await hashCode(code) } });
  if (again) await db.own(`update portal.invitations set data = data || '{"again":true}' where id = 'key-${id}'`);
  const enter = async () => {
    const done = await useKey(db, code, "test", {});
    if (done.status !== "open") throw new Error(done.status);
    return (await readSession(db, done.token!))!;
  };
  codes[id] = enter;
  return enter();
}
const codes: Record<string, () => Promise<Session>> = {};
const choose = async (id: string, notices: object) => {
  const me = (await openOwn(db, id)).people[0]!;
  await runClient(db, id, { do: "settings", name: me.name, email: me.email, language: "sv", notices: notices as never, marketing: false });
};
/** Adam answers a question from the client, which is what most often makes a phone buzz. */
async function answered(id: string) {
  const question = `q-${id}-${Math.random().toString(36).slice(2)}`;
  await runClient(db, id, { do: "ask", id: question, kind: "question", text: "Hemlig fråga om taket" });
  await adam({ do: "answer", id: question, text: "Hemligt svar" });
}
const phones = async () => (await db.pg.query<{ user_id: string; platform: string }>("select user_id, platform from portal.devices order by user_id")).rows;
const waiting = async () => (await db.pg.query<{ n: number }>("select count(*)::int as n from portal.messages where message->>'channel' = 'push' and sent_at is null")).rows[0]!.n;
/** Remembers what it was asked to say, and answers as the test wants. */
function mouth(result: Told | ((p: Phone) => Told) = "ok") {
  const said: { to: string; title: string }[] = [];
  const sender: PushSender = { tell: async (p, push) => (said.push({ to: p.token, title: push.title }), typeof result === "string" ? result : result(p)), close: () => {} };
  return { said, senders: { ios: sender, android: sender } };
}

beforeAll(async () => void (db = await testDb()));
beforeEach(() => db.reset());
afterAll(() => db.close());

describe("a phone", () => {
  it("is out of reach for everyone but the door", async () => {
    const mia = await person("mia");
    await keepPhone(db, mia, iphone(1));
    const refused = (role: Role, who: string | undefined, text: string) => expect(db.as(role, (q) => q(text), who), `${role}: ${text}`).rejects.toThrow(/permission denied/);
    for (const [role, who] of [["anon"], ["portal_importer"], ["portal_studio", "adam"], ["portal_person", "mia"], ["portal_sender"]] as [Role, string?][]) {
      await refused(role, who, "select * from portal.devices");
      await refused(role, who, "insert into portal.devices (token, user_id, session_id, platform) values (repeat('x', 40), 'mia', 'x', 'ios')");
      await refused(role, who, "delete from portal.devices");
      if (role !== "portal_sender") await refused(role, who, "select * from portal.take_pushes(5)");
      if (role !== "portal_sender") await refused(role, who, "select portal.drop_device('x')");
    }
    for (const table of ["users", "messages", "sessions", "invitations", "questions", "attendances"]) await refused("portal_sender", undefined, `select * from portal.${table}`);
    await refused("portal_sender", undefined, "select portal.has_app('mia')");
  });
  it("goes with the session: signing out, a pause and a removal all silence it", async () => {
    const [mia, per, eva] = [await person("mia"), await person("per"), await person("eva")];
    await keepPhone(db, mia, iphone(1));
    await keepPhone(db, per, android(2));
    await keepPhone(db, eva, iphone(3));
    for (const id of ["mia", "per", "eva"]) await choose(id, ALL);
    await endSession(db, mia.id);
    expect((await phones()).map((p) => p.user_id)).toEqual(["eva", "per"]);
    await answered("per");
    await adam({ do: "state", id: "per", state: "paused" });
    await db.own("delete from portal.users where id = 'eva'");
    expect((await phones()).some((p) => p.user_id === "eva")).toBe(false);
    const { said, senders } = mouth();
    await sendPushes(db, senders, words);
    expect(said).toEqual([]);
  });
  it("belongs to whoever signed in on it last, and a session has one", async () => {
    const [mia, per] = [await person("mia"), await person("per")];
    await keepPhone(db, mia, iphone(1));
    await keepPhone(db, per, iphone(1));
    expect(await phones()).toEqual([{ user_id: "per", platform: "ios" }]);
    await keepPhone(db, per, iphone(2));
    expect(await phones()).toHaveLength(1);
    await dropPhone(db, per);
    expect(await phones()).toEqual([]);
  });
  it("is only taken in when it looks like one", () => {
    expect(readPhone(iphone(1))).toEqual(iphone(1));
    expect(readPhone(android(1))).toEqual(android(1));
    for (const bad of [undefined, {}, { platform: "web", token: "a".repeat(64) }, { platform: "ios", token: "../../3/device/x".padEnd(64, "a") }, { platform: "android", token: "short" }, { platform: "android", token: `${"a".repeat(40)}\n` }]) expect(() => readPhone(bad)).toThrow();
  });
});

describe("a notice to the app", () => {
  it("is sent once, says nothing about what it concerns, and only to the one it is for", async () => {
    const [mia, per] = [await person("mia"), await person("per")];
    await keepPhone(db, mia, iphone(1));
    await keepPhone(db, per, iphone(2));
    for (const id of ["mia", "per"]) await choose(id, ALL);
    await answered("mia");
    const { said, senders } = mouth();
    expect((await Promise.all([sendPushes(db, senders, words), sendPushes(db, senders, words)])).sort()).toEqual([0, 1]);
    expect(said).toEqual([{ to: iphone(1).token, title: "answer sv" }]);
    expect((await openCircle(db, "adam")).messages.find((m) => m.channel === "push")).toMatchObject({ to: "app", kind: "answer", sentAt: expect.any(String) });
  });
  it("waits while nobody can be reached, and is let go when it is no longer news", async () => {
    const mia = await person("mia");
    await keepPhone(db, mia, iphone(1));
    await choose("mia", ALL);
    await answered("mia");
    expect(await sendPushes(db, {}, words)).toBe(0);
    expect(await waiting()).toBe(1);
    expect(await sendPushes(db, mouth("failed").senders, words)).toBe(0);
    expect(await waiting()).toBe(1);
    await db.own("update portal.messages set at = now() - interval '13 hours'");
    const late = mouth();
    expect(await sendPushes(db, late.senders, words)).toBe(0);
    expect(late.said).toEqual([]);
  });
  it("forgets a phone the app has left", async () => {
    const mia = await person("mia");
    await keepPhone(db, mia, iphone(1));
    await choose("mia", ALL);
    await answered("mia");
    await sendPushes(db, mouth("gone").senders, words);
    expect(await phones()).toEqual([]);
    expect(await waiting()).toBe(0);
  });
  it("goes by e-mail instead to someone who chose the app and no longer has it", async () => {
    const mia = await person("mia");
    await choose("mia", { ...ALL, room: [] });
    await answered("mia");
    const last = async () => (await openCircle(db, "adam")).messages.map((m) => m.channel);
    expect(await last()).toEqual(["email"]);
    await keepPhone(db, mia, iphone(1));
    await answered("mia");
    expect(await last()).toEqual(["email", "push"]);
    expect((await openOwn(db, "mia")).people[0]!.app).toBe(true);
  });
});

describe("the key for those who try the app", () => {
  it("opens again and again, and an ordinary one does not after its day", async () => {
    await person("granskare", true);
    await person("mia");
    await db.own("update portal.invitations set used_at = now() - interval '3 days'");
    expect((await codes.granskare!()).personId).toBe("granskare");
    await expect(codes.mia!()).rejects.toThrow("spent");
  });
  it("cannot be made by a client", async () => {
    await person("mia");
    await expect(db.as("portal_person", (q) => q("update portal.invitations set data = '{\"again\":true}'"), "mia")).rejects.toThrow(/permission denied/);
  });
});

describe("the services", () => {
  const push = { title: "Adam har svarat", body: "Öppna för att läsa svaret.", url: "/mitt-rum" };
  const listen = async (server: Server) => {
    await new Promise<void>((done) => void server.listen(0, "127.0.0.1", done));
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  it("at Apple get a signed pass, the app's name and the words, and say when a phone is gone", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const got: { headers: Record<string, unknown>; body: string }[] = [];
    const server = createHttp2();
    server.on("stream", (stream: ServerHttp2Stream, headers) => {
      let body = "";
      stream.on("data", (d: Buffer) => (body += d.toString()));
      stream.on("end", () => {
        got.push({ headers, body });
        const token = String(headers[":path"]).split("/").pop()!;
        const [status, reason] = token.startsWith("1") ? [200] : token.startsWith("2") ? [410, "Unregistered"] : token.startsWith("3") ? [400, "BadDeviceToken"] : [503, "Shutdown"];
        stream.respond({ ":status": status });
        stream.end(reason ? JSON.stringify({ reason }) : "");
      });
    });
    const origin = await listen(server);
    const sender = applePush({ key: privateKey.export({ type: "pkcs8", format: "pem" }) as string, keyId: "KEY1234567", teamId: "TEAM123456", appId: "se.example.portal", origin });
    expect(await Promise.all([1, 2, 3, 4].map((n) => sender.tell(iphone(n), push)))).toEqual(["ok", "gone", "gone", "failed"]);
    const first = got.find((g) => String(g.headers[":path"]).endsWith(iphone(1).token))!;
    expect(first.headers).toMatchObject({ "apns-topic": "se.example.portal", "apns-push-type": "alert" });
    expect(JSON.parse(first.body)).toEqual({ aps: { alert: { title: push.title, body: push.body }, sound: "default" }, url: "/mitt-rum" });
    const [head, body, mark] = String(first.headers.authorization).replace("bearer ", "").split(".") as [string, string, string];
    expect(JSON.parse(Buffer.from(head, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEY1234567" });
    expect(verify("sha256", Buffer.from(`${head}.${body}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(mark, "base64url"))).toBe(true);
    expect(new Set(got.map((g) => g.headers.authorization)).size).toBe(1);
    sender.close();
    await new Promise((done) => server.close(done));
    expect(await sender.tell(iphone(1), push)).toBe("failed");
  });
  it("at Google get a pass of their own first, and say when a phone is gone", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const got: { auth?: string; body: { message: { token: string } } }[] = [];
    let passes = 0;
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (d: Buffer) => (body += d.toString()));
      req.on("end", () => {
        if (req.url === "/token") {
          passes++;
          const [head, claims, mark] = new URLSearchParams(body).get("assertion")!.split(".") as [string, string, string];
          const good = verify("RSA-SHA256", Buffer.from(`${head}.${claims}`), publicKey, Buffer.from(mark, "base64url"));
          res.writeHead(good ? 200 : 401).end(JSON.stringify({ access_token: "pass" }));
          return;
        }
        const said = JSON.parse(body) as (typeof got)[number]["body"];
        got.push({ auth: req.headers.authorization, body: said });
        const gone = said.message.token === android(2).token;
        res.writeHead(gone ? 404 : said.message.token === android(3).token ? 500 : 200).end(JSON.stringify(gone ? { error: { details: [{ errorCode: "UNREGISTERED" }] } } : {}));
      });
    });
    const origin = await listen(server);
    const sender = googlePush({ project_id: "prov", client_email: "sender@example.test", private_key: privateKey.export({ type: "pkcs8", format: "pem" }) as string, token_uri: `${origin}/token` }, origin);
    expect(await Promise.all([1, 2, 3].map((n) => sender.tell(android(n), push)))).toEqual(["ok", "gone", "failed"]);
    expect(passes).toBe(1);
    expect(got.every((g) => g.auth === "Bearer pass")).toBe(true);
    expect(got.find((g) => g.body.message.token === android(1).token)!.body).toMatchObject({ message: { notification: { title: push.title, body: push.body }, data: { url: "/mitt-rum" } } });
    await new Promise((done) => server.close(done));
  });
  it("are only there with their keys", () => {
    expect(pushSenders({})).toEqual({});
    expect(Object.keys(pushSenders({ APNS_KEY: "x", APNS_KEY_ID: "x" }))).toEqual([]);
    expect(Object.keys(pushSenders({ FCM_KEY: '{"project_id":"p","client_email":"e","private_key":"k"}' }))).toEqual(["android"]);
  });
  it("know an Android app by the key it is signed with", () => {
    const print = Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, "0")).join(":");
    expect(fingerprintsOf(`${print}, nonsense`)).toEqual([print.toUpperCase()]);
    expect(androidOrigins(print)).toEqual([`android:apk-key-hash:${Buffer.from(Array.from({ length: 32 }, (_, i) => i)).toString("base64url")}`]);
  });
});

describe("the account for those who review the app", () => {
  const enter = (code: string) => useKey(db, code, "test", {});
  it("opens until it is taken away, and a new key shuts the old", async () => {
    const first = await openReviewer(db, "adam");
    expect((await enter(first.code)).status).toBe("open");
    await db.own("update portal.invitations set used_at = now() - interval '40 days'");
    expect((await enter(first.code)).status).toBe("open");
    const second = await openReviewer(db, "adam");
    expect((await enter(first.code)).status).toBe("spent");
    expect((await enter(second.code)).status).toBe("open");
    expect((await openCircle(db, "adam")).people.filter((p) => p.trial).map((p) => p.id)).toEqual([REVIEWER]);
    await closeReviewer(db, "adam");
    expect((await enter(second.code)).status).toBe("unknown");
    expect((await openCircle(db, "adam")).people.some((p) => p.id === REVIEWER)).toBe(false);
  });
  it("sees nobody else, and is part of no number", async () => {
    const mia = await person("mia");
    const { code } = await openReviewer(db, "adam");
    await enter(code);
    expect((await openOwn(db, REVIEWER)).people.map((p) => p.id)).toEqual([REVIEWER]);
    const wish = (id: string) => ({ do: "wish" as const, wish: { id, areas: [], rooms: 2 } });
    await runClient(db, REVIEWER, wish("w1"));
    const count = async () => (await db.pg.query<{ n: number }>("select portal.buyers_like('{\"rooms\":3}', '{}') as n")).rows[0]!.n;
    expect(await count()).toBe(0);
    await runClient(db, mia.personId, wish("w2"));
    expect(await count()).toBe(1);
    expect(buyersLike(await openCircle(db, "adam"), { rooms: 3 } as never)).toBe(1);
    const counted = async (who: string) => (await db.pg.query<{ yes: boolean }>("select portal.is_counted($1) as yes", [who])).rows[0]!.yes;
    expect([await counted(REVIEWER), await counted("adam"), await counted("mia")]).toEqual([false, false, true]);
  });
});
