import { describe, expect, it } from "vitest";
import { notFetched } from "./not-fetched";

describe("a part of the site that could not be fetched", () => {
  it("is recognised in the words of every browser", () => {
    for (const said of ["Failed to fetch dynamically imported module: https://x/Know.js", "error loading dynamically imported module: https://x/Know.js", "Importing a module script failed."]) expect(notFetched(new TypeError(said))).toBe(true);
    expect(notFetched(Object.assign(new Error("Loading chunk 12 failed."), { name: "ChunkLoadError" }))).toBe(true);
  });
  it("is not mixed up with a fault of our own", () => {
    expect(notFetched(new TypeError("Cannot read properties of undefined"))).toBe(false);
    expect(notFetched("dynamically imported module")).toBe(false);
  });
});
