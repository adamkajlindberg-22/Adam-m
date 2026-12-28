import { readStaffCommand } from "@ljuset/domain";
import { openCircle, runStaff } from "@ljuset/server";
import { answer, forStaff, readJson } from "@/lib/api";
import { tellPhones } from "@/lib/push";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";
export const GET = forStaff(async ({ db, session }) => answer(await openCircle(db, session.personId, files)));
/** One command about people, checked field by field here and row by row in the database. */
export const POST = forStaff(async ({ db, session, request }) => {
  const circle = await runStaff(db, session.personId, readStaffCommand(await readJson(request)));
  tellPhones();
  return answer(circle);
});
