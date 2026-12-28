import { hashCode, newCode, newId } from "@ljuset/domain";
import { connect } from "../../../packages/server/src/db";
import { useKey } from "../../../packages/server/src/door";
import { forgetPerson, runStaff } from "../../../packages/server/src/people";
import type { Page } from "@playwright/test";

const ADAM_ID = "adam";

/** Lets a made-up client in before the tests, so that whole presentations can be looked at, and forgets them afterwards. */
export default async function letIn() {
  const url = process.env.DATABASE_URL;
  if (!url || process.env.TEST_DATABASE_URL) return;
  const db = connect(url);
  const [id, code] = [newId(), newCode()];
  await runStaff(db, ADAM_ID, { do: "invite", id, contact: { name: "Testa Testsson", language: "sv" }, role: "member", homes: [], key: { id: newId(), hash: await hashCode(code) } });
  const opened = await useKey(db, code, id.slice(0, 16));
  if (opened.status === "open") process.env.MEMBER_SESSION = opened.token;
  return async () => {
    await forgetPerson(db, ADAM_ID, id);
    await db.close();
  };
}

export async function asMember(page: Page) {
  const url = process.env.BASE_URL ?? "http://localhost:3100";
  await page.context().addCookies([{ name: "session", value: process.env.MEMBER_SESSION!, url }, { name: "who", value: "client", url }]);
}
