import { describe, expect, it } from "vitest";
import { samplePage } from "../src/fixtures/maklarringen-page";
import { AROUND, emptyLibrary, placePicture, readCommand, readDraft, roomOf, type Draft, type ListingOverride } from "../src/index";
import { parseListing } from "../src/listings/maklarringen";

const listing = parseListing(samplePage(), "https://example.org/x");
const library = { ...emptyLibrary(), english: { "Adams rubrik": "Adam's headline" } };
const draft = (d: Partial<Draft>): Draft => ({ edit: { id: listing.id }, text: {}, english: {}, ...d });
const read = (d: Partial<Draft>, own = false) => readDraft(library, listing.id, own ? undefined : listing, own, draft(d));

describe("readDraft", () => {
  it("keeps only what differs from the source", () => {
    const { command } = read({ text: { price: "1 000 000", headline: "Adams rubrik" } });
    expect(command).toEqual({ do: "edit", edit: { id: listing.id, set: { headline: "Adams rubrik" }, base: { headline: "Testrubrik" }, english: {} } });
    expect(readCommand(JSON.parse(JSON.stringify(command)))).toEqual(command);
  });
  it("goes back to the source when a field is emptied, and drops the English with it", () => {
    const edit: ListingOverride = { id: listing.id, set: { headline: "Adams rubrik" }, base: { headline: "Testrubrik" }, english: { "Adams rubrik": "x" } };
    expect(read({ edit, text: { headline: "" } }).command).toEqual({ do: "edit", edit: { id: listing.id, english: {} } });
  });
  it("pairs each paragraph with its own English", () => {
    const { command } = read({ text: { description: "Ett.\n\nTvå." }, english: { description: "One.\n\nTwo." } });
    expect(command).toMatchObject({ edit: { english: { "Ett.": "One.", "Två.": "Two." } } });
    expect(read({ text: { description: "Ett.\n\nTvå." }, english: { description: "One." } }).errors).toEqual({ description: { kind: "english", count: 2 } });
  });
  it("saves the English that stands in the form when only the Swedish is changed", () => {
    const edit: ListingOverride = { id: listing.id, set: { headline: "Adams rubrik" }, base: { headline: "Testrubrik" } };
    expect(read({ edit, text: { headline: "Adams rubrik!" } }).command).toMatchObject({ edit: { english: { "Adams rubrik!": "Adam's headline" } } });
    expect(read({ edit, text: { headline: "Adams rubrik!" }, english: { headline: "" } }).command).toMatchObject({ edit: { english: {} } });
  });
  it("saves nothing while a field cannot be read, and names it", () => {
    expect(read({ text: { price: "mycket", headline: "Ny" } })).toEqual({ errors: { price: { kind: "unreadable" } } });
  });
  it("asks for an address, and for the seller's yes before a home of his own is shown", () => {
    expect(read({}, true).errors).toEqual({ address: { kind: "missing" } });
    expect(read({ text: { address: "Sjövägen 3" }, edit: { id: listing.id, visibility: "open" } }, true).errors).toEqual({ sellerApprovedAt: { kind: "missing" } });
    expect(read({ text: { address: "Sjövägen 3" } }, true).command).toMatchObject({ do: "own", facts: { address: "Sjövägen 3" } });
  });
});

describe("placePicture", () => {
  const edit: ListingOverride = { id: "x", rooms: [{ id: "hall", label: "Hall", media: ["a"] }, { id: "kok", label: "Kök", media: ["b"] }], surroundings: ["c"] };
  it("moves between rooms and the surroundings, and an empty room goes away", () => {
    const moved = placePicture(edit, "a", "kok");
    expect(moved.rooms).toEqual([{ id: "kok", label: "Kök", media: ["b", "a"] }]);
    expect(roomOf(moved, "a")).toBe("kok");
    expect(roomOf(placePicture(moved, "a", AROUND), "a")).toBe(AROUND);
    expect(placePicture({ id: "x", surroundings: ["c"] }, "c", undefined)).toEqual({ id: "x" });
  });
  it("makes a new room, or finds the one with that name", () => {
    expect(placePicture(edit, "c", { label: "Balkong mot gården" }).rooms!.at(-1)).toEqual({ id: "balkong-mot-garden", label: "Balkong mot gården", media: ["c"] });
    expect(placePicture(edit, "c", { label: "kök" }).rooms![1]).toMatchObject({ id: "kok", media: ["b", "c"] });
  });
});
