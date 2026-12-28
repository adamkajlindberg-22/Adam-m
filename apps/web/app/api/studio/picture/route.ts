import { InputError, readRecipe, readWish, RefusedError, type Hidden } from "@ljuset/domain";
import { askModel, makeVersion, ModelError } from "@ljuset/server";
import { answer, forStaff, no, readJson } from "@/lib/api";
import { files, letters } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** A new version of a picture, or a picture from a model. What must stand on it is worked out here and not by the browser. */
export const POST = forStaff(async ({ db, session, request }) => {
  const body = (await readJson(request)) as Record<string, unknown> | null;
  const of = body?.of;
  if (typeof of !== "string" || !/^[\w-]{1,80}$/.test(of)) throw new InputError("of");
  letters();
  try {
    if (body!.do === "develop") {
      const title = typeof body!.title === "string" ? body!.title.slice(0, 300) : undefined;
      return answer(await makeVersion({ db, files, of, recipe: readRecipe(body!.recipe, "recipe"), title, person: session.personId }));
    }
    if (body!.do === "ask") {
      const hide = readRecipe({ hide: body!.hide ?? [] }, "hide").hide as Hidden[] | undefined;
      return answer(await askModel({ db, files, of, made: readWish(body!.made, "made"), hide, person: session.personId }));
    }
  } catch (error) {
    if (error instanceof RefusedError) return answer({ error: "refused", why: error.refusal }, 422);
    if (error instanceof ModelError) return answer({ error: "model", why: error.why }, 409);
    throw error;
  }
  return no("input", 400);
});
