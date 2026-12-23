import { describe, expect, it } from "vitest";
import crossbow from "./fixtures/rare-crossbow.txt?raw";
import flask from "./fixtures/normal-flask.txt?raw";
import { lacksDetails, readItem } from "./item";


describe("simple copy warning", () => {
  it("is not shown for a Normal item, which has no modifier headers to find", () => {
    expect(lacksDetails(readItem(flask)!)).toBe(false);
  });

  it("is shown for a rare item copied with Ctrl+C", () => {
    const simple = crossbow.replace(/\r/g, "").split("\n").filter((l) => !l.startsWith("{")).join("\n");
    expect(lacksDetails(readItem(simple)!)).toBe(true);
    expect(lacksDetails(readItem(crossbow)!)).toBe(false);
  });
});

describe("unidentified items", () => {
  const gloves = [
    "Item Class: Gloves",
    "Rarity: Rare",
    "Engraved Bracers",
    "--------",
    "Evasion Rating: 139",
    "--------",
    "Requires: Level 76, 76 Dex",
    "--------",
    "Item Level: 79",
    "--------",
    "Unidentified (Tier 2)",
  ].join("\n");

  it("reads the tier shown on some unidentified items", () => {
    const item = readItem(gloves)!;
    expect(item.unidentified).toBe(true);
    expect(item.unidentifiedTier).toBe(2);
    expect(lacksDetails(item)).toBe(false);
  });

  it("still reads a plain Unidentified line", () => {
    const item = readItem(gloves.replace(" (Tier 2)", ""))!;
    expect(item.unidentified).toBe(true);
    expect(item.unidentifiedTier).toBeUndefined();
  });
});
