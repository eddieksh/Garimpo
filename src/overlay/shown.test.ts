import { describe, expect, it } from "vitest";
import type { CopiedItem } from "../item/item";
import type { ItemCopyEvent, Show } from "../shell/events";
import { lastToSpeak, colourOf, type ItemColours } from "./colours";
import { afterCopy, isEmpty, NOTHING, toggled, type Shown, type Sides } from "./shown";

const ring = { baseType: "Ring" } as CopiedItem;
const waystone = { baseType: "Waystone" } as CopiedItem;
const both: Sides = { map: true, price: true };
const copied = (show: Show, item: CopiedItem | null, sides: Sides = { map: false, price: true }, now: Shown = NOTHING) =>
  afterCopy(now, { show, window: "overlay", text: "as copied" }, { item, sides, notAnItem: "Not an item." }, true);
const failed = (show: Show, now: Shown, visible: boolean) =>
  afterCopy(now, { show, window: "overlay", error: "No item there." } as ItemCopyEvent, { item: null, sides: { map: false, price: false }, notAnItem: "" }, visible);
const WITH_RING = copied("item", ring);

describe("an item copied", () => {
  it("is shown as the shortcut asks", () => {
    expect(WITH_RING).toEqual({ item: ring, text: "as copied", side: "item", over: null, compare: false, problem: "" });
    expect(copied("price", ring).side).toBe("price");
    expect(copied("price", ring, { map: false, price: false }).side).toBe("item");
    expect(copied("compare", ring)).toMatchObject({ side: "item", compare: true });
    expect(copied("craft", ring).over).toEqual({ what: "craft" });
    expect(copied("search", ring).over).toEqual({ what: "search", start: null });
    expect(copied("site", ring)).toMatchObject({ side: "item", over: null });
  });
  it("is checked first when it is a waystone, unless something else was asked", () => {
    const side = (show: Show) => copied(show, waystone, both).side;
    expect((["item", "compare", "price", "site", "craft", "search"] as const).map(side)).toEqual(["map", "map", "price", "item", "item", "item"]);
  });
  it("takes the place of all there was", () => {
    const now = { ...copied("search", waystone, both), problem: "Something." };
    expect(copied("item", ring, undefined, now)).toEqual(WITH_RING);
  });
  it("may be no item at all", () => {
    expect(copied("item", null)).toMatchObject({ item: null, problem: "Not an item." });
    expect(copied("craft", null)).toMatchObject({ over: { what: "craft" }, problem: "" });
  });
});

describe("a copy that failed", () => {
  it("leaves the item shown, for which crafting or the search may be meant", () => {
    expect(failed("item", WITH_RING, true)).toBe(WITH_RING);
    const crafting = failed("craft", WITH_RING, true);
    expect(crafting).toEqual({ ...WITH_RING, over: { what: "craft" } });
    expect(failed("craft", crafting, true)).toBe(crafting);
    expect(failed("search", crafting, true).over).toEqual({ what: "search", start: null });
  });
  it("is said when nothing is shown, but for those two, which need no item", () => {
    expect(failed("item", WITH_RING, false)).toEqual({ ...NOTHING, problem: "No item there." });
    expect(failed("craft", WITH_RING, false)).toEqual({ ...NOTHING, over: { what: "craft" } });
  });
});

it("crafting opens and closes over the item", () => {
  const crafting = toggled(WITH_RING, "craft");
  expect(crafting.over).toEqual({ what: "craft" });
  expect(toggled(crafting, "search").over).toEqual({ what: "search", start: null });
  expect(toggled(crafting, "craft")).toEqual(WITH_RING);
  expect([isEmpty(WITH_RING), isEmpty(crafting), isEmpty(toggled(failed("craft", NOTHING, false), "craft"))]).toEqual([false, false, true]);
});

describe("the item's colours", () => {
  it("stay when one view follows another, which speaks before the first has left", () => {
    let now: ItemColours = {};
    const say = lastToSpeak((colours) => { now = colours; });
    say("item", { score: "orange" });
    say("price", { score: "orange" });
    say("item", null);
    expect(now).toEqual({ score: "orange" });
    say("price", null);
    expect(now).toEqual({});
    say("item", { score: "red" });
    say("item", {});
    expect(now).toEqual({});
  });
  it("go where the options say", () => {
    const colours = { grade: "blue", score: "red" };
    const at = (gradeFrame: string, scoreFrame: string) => (["title", "border"] as const).map((place) => colourOf(place, colours, { gradeFrame, scoreFrame } as never));
    expect(at("title", "border")).toEqual(["blue", "red"]);
    expect(at("title", "title")).toEqual(["blue", undefined]);
    expect(at("none", "none")).toEqual([undefined, undefined]);
    expect(colourOf("title", { score: "red" }, { gradeFrame: "title", scoreFrame: "title" } as never)).toBe("red");
    expect(colourOf("title", colours)).toBeUndefined();
  });
});
