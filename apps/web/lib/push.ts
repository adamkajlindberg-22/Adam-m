import "server-only";
import { after } from "next/server";
import { pushWords } from "@ljuset/i18n/client";
import { pushSenders, sendPushes } from "@ljuset/server";
import { database } from "./server";

const kept = globalThis as typeof globalThis & { senders?: ReturnType<typeof pushSenders> };
const senders = () => (kept.senders ??= pushSenders(process.env));

/** Sends what waits for the app, once the answer has gone out. Nobody waits for it, and what fails is tried again later. */
export const tellPhones = () =>
  after(async () => {
    const db = database();
    if (db) await sendPushes(db, senders(), (kind, language) => pushWords(language, kind)).catch((error: unknown) => console.error("the app was not told", error));
  });
