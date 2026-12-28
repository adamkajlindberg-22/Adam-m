import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import type { BrowserContext, Page } from "@playwright/test";
import type { Circle } from "@ljuset/domain";
import postgres from "postgres";
import { ADAM } from "../../../packages/server/src/maklarringen";
import { migrate } from "../../../packages/server/src/migrate";
import { stepAt, totp } from "../../../packages/server/src/secrets";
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
  /** The secret in Adam's app on the phone. */
  phone = "";
  #cookies: { name: string; value: string; url: string }[] = [];
  #name = "";
  #dist = "";
  #data = "";
  #next?: ChildProcess;

  async open(port: number, more: Record<string, string> = {}) {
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
      env: { ...process.env, NEXT_DIST_DIR: this.#dist, DATABASE_URL: url, DATA_DIR: this.#data, STUDIO_KEY: KEY, CRON_SECRET: KEY, PORTAL_SECRET: `${KEY}-portalen`, SOURCE_ORIGIN: this.agency.origin, ...more },
      stdio: ["ignore", "ignore", "inherit"],
    });
    for (let i = 0; i < 100; i++) {
      if (await fetch(`${this.base}/robots.txt`).then((r) => r.ok, () => false)) return;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error("The test portal did not start");
  }

  /** Signs Adam in once with both locks, and gives the session to a browser. */
  async asAdam(context: BrowserContext) {
    if (!this.#cookies.length) {
      const ask = async (path: string, data: object) => {
        const res = await context.request.post(this.base + path, { data });
        if (!res.ok()) throw new Error(`${path} answered ${res.status()}`);
        return res.json();
      };
      await ask("/api/studio/session", { key: KEY });
      this.phone = (await ask("/api/studio/factor", { do: "begin" })).secret;
      await ask("/api/studio/factor", { code: totp(this.phone, stepAt(Date.now())) });
      await this.keep(context);
    }
    await context.addCookies(this.#cookies);
  }
  async keep(context: BrowserContext) {
    this.#cookies = (await context.cookies(this.base)).map(({ name, value }) => ({ name, value, url: this.base }));
  }
  /** Everything the Studio knows about people, straight from the server. */
  circle = async (adam: Page) => (await adam.request.get(`${this.base}/api/studio/circle`)).json() as Promise<Circle>;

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
