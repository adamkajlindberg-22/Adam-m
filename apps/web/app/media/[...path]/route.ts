import { safePath } from "@ljuset/server";
import { files } from "@/lib/server";

/** Our own copies of the pictures. A new picture always has a new address, so a browser may keep it for a year. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = `media/${(await params).path.join("/")}`;
  const bytes = safePath(path) && path.endsWith(".webp") ? await files.read(path) : undefined;
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/webp", "Content-Length": String(bytes.length), "Cache-Control": "public, max-age=31536000, immutable" } });
}
