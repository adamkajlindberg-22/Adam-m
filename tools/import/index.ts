/**
 * Full reconciliation of Adam's listings: facts, texts, pictures.
 * Run by hand now and every night from stage 2. Safe to run again at any time.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { buildPortal, reconcile, untranslated, type Store } from "@ljuset/domain";
import { ENTRANCE, LISTING_OVERRIDES, OVERRIDES_IN_ENGLISH } from "@ljuset/domain/overrides";
import { maklarringenSource } from "./maklarringen-source";
import { storeMedia, type Manifest, type MediaJob } from "./media";

const AGENT_ID = "HAN6A24CDF57AB84749A582A15E7B687B76";
const PROFILE = "/maklare/taby/maklare/adam-lindberg";

const root = resolve(import.meta.dirname, "../..");
const priv = join(root, "packages/domain/src/fixtures/private");
const publicDir = join(root, "apps/web/public/media");

const read = async <T>(file: string): Promise<T | undefined> =>
  existsSync(file) ? (JSON.parse(await readFile(file, "utf8")) as T) : undefined;
/** Written next to the target and moved into place, so a stopped run never leaves half a file. */
const write = async (file: string, data: unknown) => {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.part`, JSON.stringify(data, null, 1));
  await rename(`${file}.part`, file);
};

const snapshot = await maklarringenSource(PROFILE).snapshot(AGENT_ID);
const { store, report } = reconcile(await read<Store>(join(priv, "store.json")), snapshot);

const wide = new Set([
  ...Object.values(ENTRANCE.lights).map((s) => s.media),
  ENTRANCE.threshold.from,
  ENTRANCE.threshold.to,
  ...ENTRANCE.rooms.map((r) => r.back),
  ...LISTING_OVERRIDES.flatMap((o) => [o.hero!, ...(o.rooms ?? []).map((r) => r.media[0]!), ...(o.surroundings ?? []).slice(0, 2)]),
]);
const jobs: MediaJob[] = snapshot.listings.flatMap((l) =>
  l.media.map((m) => ({ id: m.id, url: m.sourceUrl, path: `${l.slug}/${m.id.toLowerCase()}`, wide: wide.has(m.id), lossless: m.kind === "floorplan" })),
);
if (snapshot.agent.portraitUrl) jobs.push({ id: "agent", url: snapshot.agent.portraitUrl, path: "agent/portrait", wide: false, lossless: false });

const manifest: Manifest = (await read<Manifest>(join(priv, "media.json"))) ?? {};
const queue = [...jobs];
const failed: string[] = [];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        manifest[job.id] = await storeMedia(job, join(priv, "originals"), publicDir, manifest[job.id]);
      } catch (error) {
        failed.push(`${job.id}: ${(error as Error).message}`);
      }
    }
  }),
);
await write(join(priv, "media.json"), manifest);
await write(join(priv, "store.json"), store);

const name = (id: string) => store.listings.find((s) => s.listing.id === id)?.listing.address ?? id;
console.log(`${snapshot.listings.length} listings, ${jobs.length} pictures, ${report.unchanged} unchanged`);
for (const id of report.added) console.log(`new       ${name(id)}`);
for (const c of report.changed) console.log(`changed   ${name(c.id)}: ${c.fields.join(", ")}`);
for (const id of report.returned) console.log(`returned  ${name(id)}`);
for (const id of report.missing) console.log(`MISSING   ${name(id)} is hidden until Adam has looked at it`);
for (const o of LISTING_OVERRIDES) for (const h of o.hidden ?? []) console.log(`on hold   ${name(o.id)}: ${h.field}. ${h.reason}`);
const english = { ...OVERRIDES_IN_ENGLISH, ...(await read<Record<string, string>>(join(priv, "en.json"))) };
for (const text of untranslated(buildPortal(store, manifest, LISTING_OVERRIDES, ENTRANCE), english)) console.log(`no English yet: ${text.slice(0, 90)}`);
if (failed.length) {
  console.error(`${failed.length} pictures failed:\n${failed.join("\n")}`);
  process.exitCode = 1;
}
