import * as Crypto from "expo-crypto";

/** The shared rules make names and look at codes the way a browser does. A phone has the same things under other names. */
const missing = globalThis as { crypto?: Partial<globalThis.Crypto> };
if (!missing.crypto?.subtle || !missing.crypto.randomUUID) {
  const digest = (algorithm: string, data: BufferSource) => Crypto.digest(algorithm as Crypto.CryptoDigestAlgorithm, data);
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: { randomUUID: Crypto.randomUUID, getRandomValues: Crypto.getRandomValues, subtle: { digest } } });
}
