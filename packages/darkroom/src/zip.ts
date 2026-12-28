const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function sumOf(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Files in one bundle. Pictures cannot be packed any tighter, so nothing is: every file lies in it as it is. */
export function zip(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let at = 0;
  const block = (signature: number, middle: [number, number][], name: Uint8Array) => {
    const out = new Uint8Array(4 + middle.reduce((n, [size]) => n + size, 0) + name.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, signature, true);
    let o = 4;
    for (const [size, value] of middle) {
      if (size === 2) view.setUint16(o, value, true);
      else view.setUint32(o, value, true);
      o += size;
    }
    out.set(name, o);
    return out;
  };
  for (const { name, bytes } of files) {
    const words = new TextEncoder().encode(name);
    // Version, names in UTF-8, stored, 1 January 1980, checksum and sizes.
    const same: [number, number][] = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, 0x21], [4, sumOf(bytes)], [4, bytes.length], [4, bytes.length], [2, words.length], [2, 0]];
    const head = block(0x04034b50, same, words);
    index.push(block(0x02014b50, [[2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]], words));
    parts.push(head, bytes);
    at += head.length + bytes.length;
  }
  const size = index.reduce((n, b) => n + b.length, 0);
  const end = block(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]], new Uint8Array());
  const all = [...parts, ...index, end];
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0));
  let o = 0;
  for (const b of all) out.set(b, o), (o += b.length);
  return out;
}
