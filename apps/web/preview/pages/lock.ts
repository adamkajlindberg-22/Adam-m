import { createCipheriv, createHmac, hkdfSync } from "node:crypto";

/** Locks files so that only `keyFrom` and `unlock` in vault.ts, with the same link, can open them. */
export function locksmith(link: string) {
  const base = Buffer.from(link, "base64url");
  if (base.length !== 32) throw new Error("The key is not whole.");
  const part = (name: string) => Buffer.from(hkdfSync("sha256", base, new Uint8Array(), name, 32));
  const [lock, names, starts] = [part("files"), part("names"), part("starts")];
  const sign = (key: Buffer, bytes: Buffer) => createHmac("sha256", key).update(bytes).digest();
  return {
    /** The same content gives the same file, so what has not changed does not grow the history. No other content shares its start. */
    locked(bytes: Buffer): Buffer {
      const iv = sign(starts, bytes).subarray(0, 12);
      const cipher = createCipheriv("aes-256-gcm", lock, iv);
      return Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
    },
    /** A name that says nothing to whoever has no key, not even to someone who has the same file. */
    nameFor: (bytes: Buffer) => sign(names, bytes).toString("hex").slice(0, 32),
  };
}
