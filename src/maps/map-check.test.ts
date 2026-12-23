import { describe, expect, it } from "vitest";
import modData from "../data/mod-data.json";
import gloves from "../item/fixtures/rare-gloves.txt?raw";
import low from "../item/fixtures/rare-waystone-t1.txt?raw";
import high from "../item/fixtures/rare-waystone.txt?raw";
import { readItem } from "../item/item";
import type { MapProfile } from "../options/settings";
import { activeProfile, isMapItem, mapLines, mapModTexts, mapSummary, markCount, markOf, nextMark, withMark, withProfile, type Mark } from "./map-check";

const FIRE = "monsters deal #% of damage as extra fire";
const ranger: MapProfile = { name: "Ranger", brick: [], danger: ["players are periodically cursed with elemental weakness"], wanted: ["#% increased monster damage"] };
const map = readItem(high)!;
const marks = (text: string, profile = ranger) => Object.fromEntries(mapLines(readItem(text)!, profile).map((l) => [l.key, l.mark]));

describe("the stats of a map", () => {
  it("are read on waystones and tablets only", () => {
    expect([high, low, high.replace("Class: Waystones", "Class: Tablet"), gloves].map((text) => isMapItem(readItem(text)!))).toEqual([true, true, true, false]);
  });
  it("have the mark the profile gives them, whatever their numbers", () => {
    expect(marks(high)).toEqual({
      [FIRE]: undefined,
      "#% increased monster damage": "wanted",
      "players are periodically cursed with elemental weakness": "danger",
      "monsters have #% increased stun threshold": undefined,
      "monsters have #% increased ailment threshold": undefined,
    });
  });
  it("keep their text, without what the game adds after it", () => {
    const curse = mapLines(readItem(low)!, ranger).find((l) => /temporal chains/.test(l.key))!;
    expect(low).toContain("Temporal Chains — Unscalable Value");
    expect(curse.text).toBe("Players are periodically Cursed with Temporal Chains");
  });
  it("leave out reminders, and keep negative and reversed ranges", () => {
    const odd = high.replace("17(15-19)% increased Monster Damage", "(Damage of monsters, all types)\n-10(-10--8)% maximum Player Resistances\nPlayers gain 24(24-20)% reduced Flask Charges");
    const keys = Object.keys(marks(odd));
    expect(keys).toContain("#% maximum player resistances");
    expect(keys).toContain("players gain #% reduced flask charges");
    expect(keys.filter((k) => /all types/.test(k))).toEqual([]);
  });
  it("are all in the list of the options, once, under the same key", () => {
    const list = mapModTexts(modData);
    const keys = new Set(list.map((s) => s.key));
    expect(keys.size).toBe(list.length);
    for (const key of [...Object.keys(marks(high)), ...Object.keys(marks(low))]) expect(keys).toContain(key);
    expect(list.find((s) => s.key === FIRE)).toEqual({ key: FIRE, group: "waystone", text: "Monsters deal #% of Damage as Extra Fire" });
    expect(list.map((s) => s.group).lastIndexOf("waystone")).toBeLessThan(list.findIndex((s) => s.group === "tablet"));
  });
});

describe("marking a stat", () => {
  it("goes round: danger, brick, wanted, none", () => {
    const seen: (Mark | undefined)[] = [nextMark()];
    while (seen[seen.length - 1]) seen.push(nextMark(seen[seen.length - 1]));
    expect(seen).toEqual(["danger", "brick", "wanted", undefined]);
  });
  it("moves it from one list to another, and leaves the others and the old profile alone", () => {
    let profile = ranger;
    for (const mark of ["danger", "brick", "wanted"] as const) {
      profile = withMark(profile, FIRE, mark);
      expect(markOf(profile, FIRE)).toBe(mark);
      expect(markCount(profile)).toBe(3);
    }
    expect(withMark(profile, FIRE, undefined)).toEqual(ranger);
    expect(markCount(ranger)).toBe(2);
  });
  it("is saved in the profile in use", () => {
    const witch: MapProfile = { name: "Witch", brick: [], danger: [], wanted: [] };
    const check = { enabled: true, active: 1, profiles: [ranger, witch] };
    const changed = withMark(witch, FIRE, "brick");
    expect(withProfile(check, changed).profiles).toEqual([ranger, changed]);
    expect(withProfile({ ...check, active: 9 }, changed).profiles).toEqual([ranger, changed]);
    expect(withProfile({ ...check, profiles: [] }, changed).profiles).toEqual([changed]);
    expect(activeProfile({ ...check, active: 9 })).toBe(ranger);
  });
});

it("the map's figures", () => {
  expect(mapSummary(map).map((s) => `${s.label}=${s.value}`)).toEqual(["Waystone Tier=15", "Revives Available=0", "Monster Pack Size=+17%", "Magic Monsters=+29%", "Item Rarity=+34%"]);
});
