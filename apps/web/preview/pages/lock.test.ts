import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { locksmith } from "./lock";
import { keyFrom, unlock } from "./vault";

const link = randomBytes(32).toString("base64url");
const words = Buffer.from("Provgatan 1, fyra rum och kök");
const plain = (b: Buffer) => new Uint8Array(b).buffer as ArrayBuffer;
const read = (b: ArrayBuffer) => new TextDecoder().decode(b);

describe("the locked version to go through", () => {
  it("opens with the key in the link, packed or not", async () => {
    const { locked } = locksmith(link);
    const key = await keyFrom(link);
    expect(read(await unlock(key, plain(locked(words))))).toBe(words.toString());
    expect(read(await unlock(key, plain(locked(gzipSync(words))), 1))).toBe(words.toString());
  });
  it("stays shut for another key, and for a file someone has changed", async () => {
    const file = locksmith(link).locked(words);
    await expect(unlock(await keyFrom(randomBytes(32).toString("base64url")), plain(file))).rejects.toThrow();
    file[20]! ^= 1;
    await expect(unlock(await keyFrom(link), plain(file))).rejects.toThrow();
  });
  it("says nothing about what is in it, neither in the file nor in its name", () => {
    const [mine, theirs] = [locksmith(link), locksmith(randomBytes(32).toString("base64url"))];
    expect(mine.locked(words).includes(Buffer.from("Provgatan"))).toBe(false);
    expect(mine.nameFor(words)).not.toBe(theirs.nameFor(words));
  });
  it("gives the same file for the same content, and another start for any other", () => {
    const { locked } = locksmith(link);
    expect(locked(words).equals(locked(words))).toBe(true);
    expect(locked(words).subarray(0, 12).equals(locked(Buffer.from("Provgatan 2")).subarray(0, 12))).toBe(false);
  });
  it("does not make a lock out of half a key", () => expect(() => locksmith(link.slice(0, 20))).toThrow());
});
