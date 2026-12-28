import { InputError, readFilmAsked } from "@ljuset/domain";
import { keepFilm } from "@ljuset/server";
import { answer, forStaff, no, readBytes } from "@/lib/api";
import { files } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const MOST = 100e6;

/** A film that Adam's browser has put together: a line about it, and then the film itself. */
export const POST = forStaff(async ({ db, session, request }) => {
  // No form on another site can send this type.
  if (request.headers.get("content-type") !== "application/octet-stream") throw new InputError("content-type");
  const bytes = await readBytes(request, MOST + 100_000);
  if (!bytes) return no("large", 413);
  const end = bytes.subarray(0, 100_000).indexOf(10);
  if (end < 0) throw new InputError("film");
  const asked = readFilmAsked(JSON.parse(new TextDecoder().decode(bytes.subarray(0, end))));
  return answer(await keepFilm({ db, files, bytes: bytes.slice(end + 1), asked, person: session.personId }));
});
