import { safePath, stamp, openDocument, seal, unseal } from "@ljuset/server";
import { texts } from "@ljuset/i18n";
import { database, files } from "@/lib/server";
import { currentSession, portalSecret } from "@/lib/session";

export const dynamic = "force-dynamic";

/**
 * Our own copy of a document. Open ones are for anyone. The rest open by a personal link that soon runs out, or for
 * whoever is signed in, and only if the database says that this person may read it. A document Adam has put in himself
 * carries the reader's name on every page.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; seal?: string[] }> }) {
  const { id, seal: [sealed] = [] } = await params;
  const db = database();
  const secret = portalSecret();
  if (!db) return new Response(null, { status: 404 });
  const session = await currentSession();
  const link = sealed && secret ? unseal(secret, sealed) : undefined;
  const [document, reader] = link?.text.split("/") ?? [];
  if (link?.expired && session && session.personId === reader && document === id) {
    return Response.redirect(new URL(`/dokument/${id}/${seal(secret!, link.text, Date.now() + 3_600_000)}`, request.url), 302);
  }
  const person = link && !link.expired && document === id ? reader : session?.personId;
  const row = await openDocument(db, id, person);
  const path = row?.document.url.replace("/dokument/", "documents/");
  const bytes = path && safePath(path) ? await files.read(path) : undefined;
  if (!row || !bytes) {
    // A link that has run out gets an explanation instead of an empty page.
    return link?.expired ? new Response(texts("sv").say.home.documents.expired, { status: 410, headers: { "Content-Type": "text/plain; charset=utf-8" } }) : new Response(null, { status: 404 });
  }
  let body: Uint8Array = bytes;
  if (person && row.level !== "public" && id.startsWith("ADAM-")) {
    const [who] = await db.as("portal_person", (q) => q<{ name: string }>("select name from portal.users where id = $1", [person]), person);
    if (!who) return new Response(null, { status: 404 });
    const { say, format } = texts("sv");
    body = await stamp(bytes, who.name, say.home.documents.stamp(who.name, format.date(new Date())));
  }
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(body.length),
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.document.name)}.pdf`,
      "Cache-Control": row.level === "public" ? "private, max-age=600" : "no-store",
      // The address holds the key, so it is not passed on to anyone.
      "Referrer-Policy": "no-referrer",
    },
  });
}
