import { describe, expect, it } from "vitest";
import {
  addReading, addTab, ARCHIVE_KEY, deleteArchive, emptyArchive, loadArchive, MOST_POINTS, pointsOf, removeTab, saveArchive, tabsOf,
} from "./archive";
import { parseCounter } from "./count";
import { QUOTE, read, slotsOf, withTabs } from "./samples";

const storage = (kept: Record<string, string> = {}) => ({
  kept,
  getItem: (key: string) => kept[key] ?? null,
  setItem: (key: string, value: string) => { kept[key] = value; },
  removeItem: (key: string) => { delete kept[key]; },
});

it("a count is what the game wrote, or unknown", () => {
  expect(parseCounter("7")).toEqual({ kind: "exact", value: 7 });
  expect(parseCounter("5000")).toEqual({ kind: "exact", value: 5000 });
  expect(parseCounter("9K")).toEqual({ kind: "approximate", lower: 9_000, upperExclusive: 10_000 });
  expect(parseCounter("105.3K")).toEqual({ kind: "approximate", lower: 105_300, upperExclusive: 105_400 });
  // Something was lost of these, or added: none is a smaller or a larger number.
  for (const text of [null, "", "0", "07", "K", ".5K", "3.K", "3.25K", "12.5", "4k", "1 2", "l2", "1,200", "-3", "1234567890"]) expect([text, parseCounter(text)]).toEqual([text, { kind: "unknown" }]);
});

describe("the user's tabs", () => {
  it("each has a name of its own in its league", () => {
    const { archive, id } = addTab(emptyArchive(), "  Main ", "Standard");
    expect(archive.tabs).toEqual([{ id, name: "Main", league: "Standard" }]);
    expect(() => addTab(archive, "   ", "Standard")).toThrow("Give the tab a name.");
    expect(() => addTab(archive, "MAIN", "standard")).toThrow("A tab already has this name.");
    expect(tabsOf(addTab(archive, "Main", "Hardcore").archive, "HARDCORE")).toHaveLength(1);
  });
  it("one that is removed takes what was read of it, and only that", () => {
    let archive = read(withTabs("one", "two"), "one", 1, { "Divine Orb": "1" });
    archive = read(archive, "two", 2, { "Divine Orb": "2" });
    archive = read(archive, "one", 3, { "Divine Orb": "3" });
    const before = JSON.stringify(archive);
    const left = removeTab(archive, "one");
    expect(JSON.stringify(archive)).toBe(before);
    expect(left.tabs.map(({ id }) => id)).toEqual(["two"]);
    expect(left.points.map(({ at, tabId, readings }) => [at, tabId, Object.keys(readings)])).toEqual([[2, "two", ["two"]], [3, null, ["two"]]]);
    expect(Object.keys(read(left, "two", 4, {}).points[2]!.readings)).toEqual(["two"]);
    expect(removeTab(left, "two")).toEqual(emptyArchive());
  });
});

describe("a reading", () => {
  it("has the other tabs as they were last read, and only the prices it needs", () => {
    const first = read(withTabs("one", "two"), "one", 1, { "Divine Orb": "1" });
    const { points } = read(first, "two", 2, { "Chaos Orb": "5", "Regal Orb": "8" });
    expect(points[1]).toMatchObject({ at: 2, tabId: "two", league: "Standard", readings: { one: { at: 1 }, two: { at: 2 } } });
    expect(points[1]!.quote).toEqual({ fetchedAt: 7, units: QUOTE.units, values: { "Divine Orb": 400, "Chaos Orb": 20 } });
  });
  it("keeps its prices when they change later", () => {
    const changing = structuredClone(QUOTE);
    const archive = addReading(withTabs("one"), "one", slotsOf({ "Divine Orb": "1" }), changing, 1, null);
    changing.units.divine = 1;
    changing.values["Divine Orb"] = 1;
    expect(archive.points[0]!.quote).toMatchObject({ units: { divine: 400 }, values: { "Divine Orb": 400 } });
  });
  it("is of a known tab, with the prices of its league", () => {
    expect(() => read(withTabs("one"), "two", 1, {})).toThrow("Choose the tab");
    expect(() => addReading(withTabs("one"), "one", [], { ...QUOTE, league: "Hardcore" }, 1, null)).toThrow("another league");
  });
  it("the oldest of its league goes when there are too many, never one of another", () => {
    let archive = withTabs("one");
    archive.tabs.push({ id: "other", name: "one", league: "Hardcore" });
    archive = addReading(archive, "other", [], { ...QUOTE, league: "Hardcore" }, 0, null);
    for (let at = 1; at <= MOST_POINTS + 3; at++) archive = read(archive, "one", at, {});
    expect(pointsOf(archive, "Hardcore").map(({ at }) => at)).toEqual([0]);
    const kept = pointsOf(archive, "Standard").map(({ at }) => at);
    expect([kept.length, kept[0], kept[kept.length - 1]]).toEqual([MOST_POINTS, 4, MOST_POINTS + 3]);
  });
  it("is small: all of them fit where the browser keeps them", () => {
    const names = Array.from({ length: 37 }, (_, place) => `The Longest Currency Name ${place}`);
    const quote = { ...QUOTE, values: Object.fromEntries(names.map((name) => [name, 1 / 3])) };
    let archive = withTabs("one", "two", "three");
    for (const tab of ["one", "two", "three"]) archive = addReading(archive, tab, slotsOf(Object.fromEntries(names.map((name) => [name, "21.6K"]))), quote, 1, null);
    expect(JSON.stringify(archive.points[2]).length * MOST_POINTS).toBeLessThan(5_000_000);
  });
});

describe("what is kept on this computer", () => {
  it("comes back as it was", () => {
    const place = storage();
    expect(loadArchive(place)).toEqual(emptyArchive());
    const archive = read(withTabs("one"), "one", 1, { "Divine Orb": "1", "Chaos Orb": "2.5K", "Vaal Orb": "?" }, { at: 1, seconds: 60 });
    saveArchive(place, archive);
    expect(loadArchive(place)).toEqual(archive);
  });
  it("is left alone when it can't be read", () => {
    const point = { id: "p", league: "", at: 1, tabId: null, readings: {}, quote: null, played: null };
    const archive = (points: unknown[]) => JSON.stringify({ version: 2, tabs: [], points });
    for (const text of [
      "", "{", "null", "[]", JSON.stringify({ version: 1, tabs: [], points: [] }), JSON.stringify({ version: 2, tabs: [{ id: 1 }], points: [] }), archive([null]),
      archive([{ ...point, at: "1" }]), archive([{ ...point, quote: { values: {} } }]), archive([{ ...point, readings: { one: { at: 1, counts: { Orb: { kind: "exact" } } } } }]),
    ]) {
      const place = storage({ [ARCHIVE_KEY]: text });
      expect(() => loadArchive(place), text).toThrow("damaged");
      expect(place.kept).toEqual({ [ARCHIVE_KEY]: text });
    }
    expect(loadArchive(storage({ [ARCHIVE_KEY]: archive([point]) })).points).toEqual([point]);
  });
  it("is all deleted when the user says so, what an older version left too", () => {
    const place = storage({ [ARCHIVE_KEY]: "{", "garimpo.wealth1": "{}", other: "1" });
    deleteArchive(place);
    expect(place.kept).toEqual({ other: "1" });
  });
});
