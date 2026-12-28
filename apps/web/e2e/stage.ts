import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import postgres from "postgres";
import { ADAM } from "../../../packages/server/src/maklarringen";
import { migrate } from "../../../packages/server/src/migrate";
import { TestAgency } from "../../../packages/server/test/agency";

const WEB = join(import.meta.dirname, "..");
export const KEY = "nyckel-bara-for-testerna-0123456789";

/**
 * A whole portal of its own: an empty database, a made-up agency that stands in for Mäklarringen's site, and a copy
 * of the build. Needs TEST_DATABASE_URL, a database server where the tests may create and drop databases.
 */
export class Stage {
  agency = new TestAgency(ADAM.id);
  base = "";
  #name = "";
  #dist = "";
  #data = "";
  #next?: ChildProcess;

  async open(port: number) {
    const server = process.env.TEST_DATABASE_URL!;
    this.#name = `portal_e2e_${port}`;
    const admin = postgres(server, { max: 1, onnotice: () => {} });
    await admin.unsafe(`drop database if exists ${this.#name}`);
    await admin.unsafe(`create database ${this.#name}`);
    await admin.end();
    const url = Object.assign(new URL(server), { pathname: `/${this.#name}` }).href;
    await migrate(url);
    await this.agency.open();

    this.#dist = `.next-e2e-${port}`;
    this.#data = mkdtempSync(join(tmpdir(), "ljuset-e2e-"));
    rmSync(join(WEB, this.#dist), { recursive: true, force: true });
    cpSync(join(WEB, ".next"), join(WEB, this.#dist), { recursive: true, filter: (from) => !["cache", "dev", "standalone"].includes(basename(from)) });
    this.base = `http://localhost:${port}`;
    this.#next = spawn(process.execPath, [join(WEB, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], {
      cwd: WEB,
      env: { ...process.env, NEXT_DIST_DIR: this.#dist, DATABASE_URL: url, DATA_DIR: this.#data, STUDIO_KEY: KEY, CRON_SECRET: KEY, SOURCE_ORIGIN: this.agency.origin },
      stdio: ["ignore", "ignore", "inherit"],
    });
    for (let i = 0; i < 100; i++) {
      if (await fetch(`${this.base}/robots.txt`).then((r) => r.ok, () => false)) return;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error("The test portal did not start");
  }

  /** What the schedule does every hour. */
  read = async () => (await fetch(`${this.base}/api/sync`, { headers: { authorization: `Bearer ${KEY}` } })).json() as Promise<{ status: string }>;

  async close() {
    this.#next?.kill();
    await this.agency.close();
    if (this.#dist) rmSync(join(WEB, this.#dist), { recursive: true, force: true });
    if (this.#data && existsSync(this.#data)) rmSync(this.#data, { recursive: true, force: true });
    const admin = postgres(process.env.TEST_DATABASE_URL!, { max: 1, onnotice: () => {} });
    await admin.unsafe(`drop database if exists ${this.#name} with (force)`);
    await admin.end();
  }
}
