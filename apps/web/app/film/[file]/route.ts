import { files } from "@/lib/server";

/** Our own films. A player asks for a piece at a time, and an iPhone plays nothing from a server that cannot give one. */
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const type = { mp4: "video/mp4", webm: "video/webm" }[/^f-[a-f0-9-]{36}\.(mp4|webm)$/.exec(file)?.[1] ?? ""];
  const film = type && (await files.open(`films/${file}`));
  if (!film) return new Response(null, { status: 404 });
  const { size } = film;
  const headers = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=31536000, immutable" };
  const [asked, a, b] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "") ?? [];
  if (!asked || (!a && !b)) return new Response(film.part(0, size - 1), { headers: { ...headers, "Content-Length": String(size) } });
  // "bytes=-500" is the last 500.
  const from = a ? Number(a) : Math.max(0, size - Number(b));
  const to = a && b ? Math.min(Number(b), size - 1) : size - 1;
  if (from > to || from >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  return new Response(film.part(from, to), { status: 206, headers: { ...headers, "Content-Range": `bytes ${from}-${to}/${size}`, "Content-Length": String(to - from + 1) } });
}
