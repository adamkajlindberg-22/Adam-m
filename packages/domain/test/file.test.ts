import { describe, expect, it } from "vitest";
import { decodeFile, FACT_KEYS, FACTS, fileTemplate, readFact, readHomesFile, writeFact, type FactValue } from "../src/index";

describe("readFact", () => {
  it.each([
    ["price", "2 995 000 kr", 2_995_000],
    ["price", "2\u00a0995\u00a0000", 2_995_000],
    ["livingArea", "92,5 m²", 92.5],
    ["builtYear", "1958", 1958],
    ["elevator", "Ja", true],
    ["elevator", "nej", false],
    ["status", "Snart till salu", "coming"],
    ["energyClass", "d", "D"],
    ["association.taxStatus", "Oäkta", "non-genuine"],
    ["highlights", "+ Ett\n+ Två", ["Ett", "Två"]],
    ["description", "Första\nraden.\n\nAndra.", ["Första raden.", "Andra."]],
    ["price", "  ", undefined],
  ] as const)("reads %s from %j", (key, text, value) => expect(readFact(key, text)).toEqual(value));
  it.each([
    ["price", "ca 3 miljoner"],
    ["price", "-1"],
    ["builtYear", "58"],
    ["elevator", "kanske"],
    ["status", "borta"],
  ] as const)("refuses %s from %j instead of guessing", (key, text) => expect(() => readFact(key, text)).toThrow(RangeError));
  it("writes what it can read back", () => {
    const values: [(typeof FACT_KEYS)[number], FactValue][] = [["livingArea", 92.5], ["balcony", true], ["highlights", ["a", "b"]], ["description", ["a", "b"]], ["status", "sold"]];
    for (const [key, value] of values) expect(readFact(key, writeFact(key, value))).toEqual(value);
  });
});

describe("readHomesFile", () => {
  it("reads a Swedish Excel file, with quotes and line breaks inside cells", () => {
    const { rows, unknown } = readHomesFile('Adress;Pris;Hiss;Beskrivning;Egen kolumn\r\nSjövägen 3;5 000 000;ja;"Ljust; och ""tyst"".\n\nNära vatten.";x\r\n;;;;\r\n');
    expect(rows).toEqual([{ line: 2, facts: { address: "Sjövägen 3", price: 5_000_000, elevator: true, description: ['Ljust; och "tyst".', "Nära vatten."] }, problems: [] }]);
    expect(unknown).toEqual(["Egen kolumn"]);
  });
  it("names the cell that cannot be read and keeps the rest", () => {
    const { rows } = readHomesFile("adress,pris,rum\nSjövägen 3,kanske fem,3\n,1,1");
    expect(rows[0]).toEqual({ line: 2, facts: { address: "Sjövägen 3", rooms: 3 }, problems: [{ column: "Pris", value: "kanske fem" }] });
    expect(rows[1]!.problems).toEqual([{ column: "Adress", value: "" }]);
  });
  it("says so when the file is something else", () => expect(readHomesFile("Namn;Telefon\nA;1").missingAddress).toBe(true));
  it("gives an empty file whose every heading it knows", () => {
    const file = readHomesFile(fileTemplate());
    expect(file).toEqual({ rows: [], unknown: [], missingAddress: false });
    expect(new Set(FACT_KEYS.map((k) => FACTS[k].column)).size).toBe(FACT_KEYS.length);
  });
  it("reads old Excel files where å, ä and ö are stored another way", () => {
    expect(decodeFile(new Uint8Array([0x53, 0x6a, 0xf6]).buffer)).toBe("Sjö");
    expect(decodeFile(new TextEncoder().encode("Sjö").buffer as ArrayBuffer)).toBe("Sjö");
  });
});
