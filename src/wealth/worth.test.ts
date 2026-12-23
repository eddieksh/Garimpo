import { describe, expect, it } from "vitest";
import { removeTab, type Archive } from "./archive";
import type { PlayedMark } from "./played";
import { rateOf } from "./rate";
import { HOUR, MINUTE, read, withTabs } from "./samples";
import { history, priceIn, totalOf, worthOf } from "./worth";

describe("what a point is worth", () => {
  const archive = read(withTabs("one"), "one", 1, { "Divine Orb": "3", "Chaos Orb": "2K", "Vaal Orb": "?", "Regal Orb": "9", "Orb of Alchemy": "0" });
  const [point] = archive.points;

  it("in divines, at its own prices; what isn't known is counted apart", () => {
    // 2K is 2,000 at least, at 20 / 400 each.
    expect(totalOf(point!)).toEqual({ divines: 103, unread: 1, unpriced: 1 });
    expect(priceIn("exalted", point!, "Chaos Orb")).toBe(10);
    expect(priceIn("exalted", point!, "Regal Orb")).toBeUndefined();
    expect(["Divine Orb", "Chaos Orb", "Vaal Orb", "Regal Orb", "Orb of Alchemy", "Another"].map((name) => worthOf(point!, "one", name))).toEqual([3, 100, undefined, undefined, 0, undefined]);
  });
  it("all the league's tabs, or one of them", () => {
    const both = read(archive, "one", 2, { "Divine Orb": "4" });
    const second = read({ ...both, tabs: [...both.tabs, { id: "two", name: "two", league: "Standard" }] }, "two", 3, { "Divine Orb": "10" });
    expect(history(second, "standard").map(({ at, divines }) => [at, divines])).toEqual([[1, 103], [2, 4], [3, 14]]);
    expect(totalOf(second.points[2]!, "two").divines).toBe(10);
    expect(history(second, "Hardcore")).toEqual([]);
  });
  it("isn't zero when nothing says what a divine was: it isn't known", () => {
    for (const quote of [null, { ...point!.quote!, units: { exalted: 2 } }, { ...point!.quote!, units: { divine: 0 } }]) {
      const unpriced: Archive = { ...archive, points: [{ ...point!, quote }] };
      expect(totalOf(unpriced.points[0]!)).not.toHaveProperty("divines");
      expect(history(unpriced, "Standard")).toEqual([]);
    }
  });
});

describe("what is earned for each hour played", () => {
  const rate = (archive: Archive) => rateOf(archive, "Standard", "Ask the game.");
  /** The time played at that moment. */
  const at = (time: number, seconds: number, more: Partial<PlayedMark> = {}): PlayedMark => ({ at: time, seconds, ...more });
  const start = read(withTabs("one", "two"), "one", 0, { "Divine Orb": "10", "Chaos Orb": "20" }, at(0, 500));

  it("is of the time played, not of the clock's", () => {
    // 5 divines more, and 40 chaos: 2 divines. In half an hour of the four that went by.
    const later = read(start, "one", 4 * HOUR, { "Divine Orb": "15", "Chaos Orb": "60" }, at(4 * HOUR, 500 + 1800));
    expect(rate(later)).toEqual({ perHour: 14, gain: 7, seconds: 1800, tabId: "one", compared: 2 });
    const poorer = read(start, "one", HOUR, { "Divine Orb": "9", "Chaos Orb": "20" }, at(HOUR, 4100));
    expect(rate(poorer)).toMatchObject({ gain: -1, perHour: -1 });
  });
  it("leaves out what wasn't known both times", () => {
    const later = read(start, "one", HOUR, { "Divine Orb": "?", "Chaos Orb": "40", "Vaal Orb": "300" }, at(HOUR, 4100));
    expect(rate(later)).toMatchObject({ gain: 1, compared: 1 });
    expect(rate(read(start, "one", HOUR, { "Divine Orb": "?" }, at(HOUR, 4100)))).toEqual({ reason: "No counter was readable in both readings." });
  });
  it("compares a tab with itself: another one that comes or goes isn't a gain or a loss", () => {
    const added = read(start, "two", MINUTE, { "Divine Orb": "90" }, at(MINUTE, 560));
    expect(rate(added)).toEqual({ reason: "First reading of this tab." });
    const later = read(added, "one", HOUR, { "Divine Orb": "11" }, at(HOUR, 4100));
    expect(rate(later)).toMatchObject({ gain: 1, seconds: 3600, tabId: "one" });
    expect(rate(removeTab(later, "two"))).toEqual(rate(later));
    expect(rate(removeTab(later, "one"))).toEqual({ reason: "Refresh twice to measure it." });
    const second = read(later, "two", HOUR + MINUTE, { "Divine Orb": "93" }, at(HOUR + MINUTE, 4160));
    expect(rate(second)).toMatchObject({ gain: 3, seconds: 3600, tabId: "two" });
  });

  const next = (time: number, played: PlayedMark | null, from = start) => read(from, "one", time, { "Divine Orb": "11" }, played);
  it.each<[string, Archive, string]>([
    ["nothing was read", withTabs("one"), "Refresh twice"],
    ["it was read once", start, "First reading"],
    ["the time wasn't asked for", next(HOUR, null), "Ask the game."],
    ["it wasn't the time before", next(HOUR, at(HOUR, 4100), read(withTabs("one"), "one", 0, {})), "No /played at the previous"],
    ["the answer is the one of before", next(MINUTE, at(0, 500)), "No new /played"],
    ["another character has played less", next(HOUR, at(HOUR, 60)), "another character"],
    ["another character has played more than went by", next(HOUR, at(HOUR, 90_000)), "another character"],
    ["another one was asked about in between", next(HOUR, at(HOUR, 4100, { otherCharacter: true })), "another character"],
    ["the user was away", next(HOUR, at(HOUR, 500)), "No time played"],
    ["the answers came too long before, for so short a time", next(3 * MINUTE, at(2 * MINUTE, 620)), "Too little time"],
  ])("can't be told where %s", (_, archive, reason) => expect(rate(archive)).toEqual({ reason: expect.stringContaining(reason) }));
});
