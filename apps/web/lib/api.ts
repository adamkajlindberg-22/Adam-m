import "server-only";
import { InputError } from "@ljuset/domain";
import type { Db, Session } from "@ljuset/server";
import { database } from "./server";
import { currentSession, staffSession } from "./session";

/** Answers about a person are never kept anywhere on the way. */
export const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const no = (error: string, status: number) => answer({ error }, status);

type Work = (at: { db: Db; session: Session; request: Request }) => Promise<Response>;
const wrap =
  (who: () => Promise<Session | undefined>, work: Work) =>
  async (request: Request): Promise<Response> => {
    const session = await who();
    if (!session) return no("closed", 401);
    return guard(() => work({ db: database()!, session, request }));
  };
/** For whoever works here, and for whoever is signed in. */
export const forStaff = (work: Work) => wrap(staffSession, work);
export const forClient = (work: Work) => wrap(currentSession, work);

export async function guard(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof SyntaxError) return no("input", 400);
    if (error instanceof InputError) return error.message === "owner" || error.message === "staff" ? no("forbidden", 403) : answer({ error: "input", field: error.message }, 400);
    if (error instanceof Error && /permission denied|row-level security/.test(error.message)) return no("forbidden", 403);
    throw error;
  }
}
/** A page on another site can send a form, but not JSON with someone's cookie. */
export async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new InputError("content-type");
  return request.json();
}
export async function readBytes(request: Request, most: number): Promise<Uint8Array | undefined> {
  if (Number(request.headers.get("content-length") ?? 0) > most) return undefined;
  const bytes = new Uint8Array(await request.arrayBuffer());
  return bytes.length > most ? undefined : bytes;
}
