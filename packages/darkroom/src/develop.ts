import { tidy, type Recipe } from "@ljuset/domain";
import { light } from "./light";
import { copy, type Pixels } from "./pixels";
import { reshape } from "./shape";
import { dusk, hide, layMade, paint } from "./steps";

/**
 * Carries out a recipe on the original, always in the same order and always from the start. The browser runs it on a small
 * copy while Adam works, and the server on the whole picture when he saves. Words and labels are drawn afterwards, at the
 * size they will be seen in. `made` is the picture the model gave, which the recipe only points at.
 */
export function develop(original: Pixels, recipe: Recipe, made?: Pixels): Pixels {
  const r = tidy(recipe);
  if (r.made && !made) throw new Error("The picture from the model is missing");
  const p = copy(original);
  if (r.made && made) layMade(p, made, r.made.area);
  // After the model's part, so that nobody it was not to see comes back through it.
  if (r.hide) hide(p, r.hide);
  if (r.paint) paint(p, r.paint);
  if (r.dusk) dusk(p, r.dusk);
  if (r.light) light(p, r.light);
  return reshape(p, r.shape);
}
