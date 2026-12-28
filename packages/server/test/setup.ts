import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import sharp from "sharp";
import { asHtml, samplePage } from "../../domain/src/fixtures/maklarringen-page";
import { diskFiles, type Db } from "../src/index";
import { migrations } from "../src/migrate";

/** The real migrations in a database that lives and dies with the test file. `reset` gives an empty one again. */
export async function testDb(): Promise<Db & { pg: PGlite; reset(): Promise<void> }> {
  const pg = await PGlite.create();
  const build = async () => {
    for (const { text } of await migrations()) await pg.exec(text);
  };
  await build();
  return {
    pg,
    reset: async () => {
      await pg.exec("drop schema portal cascade");
      await build();
    },
    as: (role, work) =>
      pg.transaction(async (tx) => {
        await tx.exec(`set local role ${role}`);
        return work(async (text, values) => (await tx.query(text, values)).rows as never);
      }) as never,
    own: async (text) => void (await pg.exec(text)),
    close: () => pg.close(),
  };
}

export const testFiles = async () => diskFiles(await mkdtemp(join(tmpdir(), "ljuset-")));

/** A made-up agency on this machine, with the same kind of pages as the real one. */
export class TestAgency {
  homes = new Map<string, Record<string, unknown>>();
  about = "Källans ord om mäklaren.";
  down = false;
  brokenPictures = false;
  requests: string[] = [];
  origin = "";
  #server?: Server;

  put(id: string, over: Record<string, unknown> = {}) {
    const picture = (key: string, order: number, more = {}) => ({ _key: `${id}_${key}`, Url: `${this.origin}/picture/${id}_${key}`, OrderNumber: order, ShowImageOnInternet: true, ...more });
    this.homes.set(id, samplePage({
      VitecId: id,
      slug: { current: `testgatan-1a-al-${id.toLowerCase()}` },
      AssignmentBrokerId: "HAN_TEST",
      Images: [picture("M1", 1), picture("M2", 2, { Category: "Planritningar" })],
      AccordionsData: { ...(samplePage().AccordionsData as object), Documents: [{ id: `${id}_D1`, Name: "Årsredovisning_2024.pdf", Url: `${this.origin}/document/${id}` }] },
      ...over,
    }));
  }

  async open() {
    const png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: "#C79A6B" } }).png().toBuffer();
    this.#server = createServer((req, res) => {
      const url = req.url!;
      this.requests.push(url);
      if (this.down) return void res.writeHead(503).end();
      if (url.startsWith("/picture/")) return void (this.brokenPictures ? res.writeHead(404).end() : res.writeHead(200, { "content-type": "image/png" }).end(png));
      if (url.startsWith("/document/")) return void res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF-1.7 test");
      const home = [...this.homes.entries()].find(([, h]) => url.endsWith((h.slug as { current: string }).current));
      if (home) return void res.writeHead(200, { "content-type": "text/html" }).end(asHtml(home[1]));
      const objects = [...this.homes.entries()].map(([id, h]) => ({ _id: id, slug: h.slug }));
      const links = objects.map((o) => `<a href="/maklare/taby/till-salu/${(o.slug as { current: string }).current}"></a>`).join("");
      res.writeHead(200, { "content-type": "text/html" }).end(links + asHtml({ _id: "HAN_TEST", BrokerName: "Test Testsson", Title: "Reg Fastighetsmäklare", BrokerAbout: this.about, ObjectsCount: objects.length, Objects: objects }));
    });
    await new Promise<void>((done) => this.#server!.listen(0, "127.0.0.1", done));
    this.origin = `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
    return this;
  }
  close = () => new Promise<void>((done) => this.#server!.close(() => done()));
}
