import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import sharp from "sharp";
import { asHtml, samplePage } from "../../domain/src/fixtures/maklarringen-page";

/** A made-up agency on this machine, with the same kind of pages as the real one. */
export class TestAgency {
  homes = new Map<string, Record<string, unknown>>();
  about = "Källans ord om mäklaren.";
  down = false;
  brokenPictures = false;
  requests: string[] = [];
  origin = "";
  #server?: Server;

  constructor(private broker = "HAN_TEST") {}

  put(id: string, over: Record<string, unknown> = {}) {
    const picture = (key: string, order: number, more = {}) => ({ _key: `${id}_${key}`, Url: `${this.origin}/picture/${id}_${key}`, OrderNumber: order, ShowImageOnInternet: true, ...more });
    this.homes.set(id, samplePage({
      VitecId: id,
      slug: { current: `testgatan-1a-al-${id.toLowerCase()}` },
      AssignmentBrokerId: this.broker,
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
      res.writeHead(200, { "content-type": "text/html" }).end(links + asHtml({ _id: this.broker, BrokerName: "Test Testsson", Title: "Reg Fastighetsmäklare", EmailAddress: "maklaren@example.se", BrokerAbout: this.about, ObjectsCount: objects.length, Objects: objects }));
    });
    await new Promise<void>((done) => this.#server!.listen(0, "127.0.0.1", done));
    this.origin = `http://127.0.0.1:${(this.#server.address() as AddressInfo).port}`;
    return this;
  }
  close = () => new Promise<void>((done) => this.#server!.close(() => done()));
}
