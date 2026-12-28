import { expect, it } from "vitest";
import { same } from "../src/index";

it("compares content, whatever order the database gives the fields in", () => {
  expect(same({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 })).toBe(true);
  expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true);
  expect(same(undefined, null)).toBe(true);
  expect(same([1, 2], [2, 1])).toBe(false);
  expect(same([], {})).toBe(false);
  expect(same({ a: 0 }, {})).toBe(false);
  expect(same("1", 1)).toBe(false);
});
