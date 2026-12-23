import { describe, expect, it } from "vitest";
import { modData } from "../data/mod-data";
import { mapModTexts } from "./map-check";
import { fragment, SEARCH_LIMIT, stashSearch } from "./stash-search";

const MODS = mapModTexts(modData).filter((m) => m.group === "waystone").map((m) => m.key);
const profile = (marks: { brick?: string[]; danger?: string[]; wanted?: string[] }) => ({ name: "Test", brick: [], danger: [], wanted: [], ...marks });
const ANY = { danger: true, wanted: false, tier: 1 };
/** As the game's box reads it: every quoted term, "!" for none of it. */
const matches = (search: string, text: string) =>
  [...search.matchAll(/"([^"]+)"/g)].every(([, term]) => (term!.startsWith("!") ? !new RegExp(term!.slice(1), "i").test(text) : new RegExp(term!, "i").test(text)));
const waystone = (tier: number, ...mods: string[]) => [`Waystone (Tier ${tier})`, `Waystone Tier: ${tier}`, "Revives Available: 0", "Monster Pack Size: +17%", "Item Rarity: +34%", "Item Level: 79", ...mods.map((m) => m.replace(/#/g, "20"))].join("\n");

describe("stash search from the map marks", () => {
  it("each modifier alone: leaves out the waystones that have it, and no other", () => {
    expect(MODS.length).toBeGreaterThan(30);
    const unknown: string[] = [];
    for (const key of MODS) {
      const { text, left } = stashSearch(profile({ brick: [key] }), ANY, MODS);
      if (left.length) { unknown.push(key); continue; }
      expect(matches(text, waystone(15, key)), text).toBe(false);
      for (const other of MODS) if (other !== key) expect(matches(text, waystone(15, other)), `${text} / ${other}`).toBe(true);
    }
    // Texts wholly inside another one's can't be told apart: said to the user, never guessed.
    expect(unknown.length).toBeLessThan(MODS.length / 8);
  });

  it("dangers only when asked, wanted ones as a second group", () => {
    const p = profile({ brick: ["monsters are evasive"], danger: ["monsters are armoured"], wanted: ["area has patches of shocked ground"] });
    const strict = stashSearch(p, { danger: true, wanted: true, tier: 1 }, MODS).text;
    expect(matches(strict, waystone(15, "Monsters are Armoured", "Area has patches of Shocked Ground"))).toBe(false);
    expect(matches(strict, waystone(15, "Area has patches of Shocked Ground"))).toBe(true);
    expect(matches(strict, waystone(15))).toBe(false);
    const loose = stashSearch(p, { danger: false, wanted: false, tier: 1 }, MODS).text;
    expect(matches(loose, waystone(15, "Monsters are Armoured"))).toBe(true);
    expect(matches(loose, waystone(15, "Monsters are Evasive"))).toBe(false);
  });

  it.each([1, 2, 9, 10, 14, 16])("from tier %i up", (tier) => {
    const { text } = stashSearch(profile({ brick: ["monsters are evasive"] }), { ...ANY, tier }, MODS);
    for (let t = 1; t <= 16; t++) expect(matches(text, waystone(t)), `${text} tier ${t}`).toBe(t >= tier);
  });

  it("never longer than the box, bricks kept first, and says what is missing", () => {
    const all = profile({ brick: MODS.slice(0, 4), danger: MODS.slice(4), wanted: [] });
    const { text, left } = stashSearch(all, { ...ANY, tier: 10 }, MODS, 90);
    expect(text.length).toBeLessThanOrEqual(90);
    expect(left.length).toBeGreaterThan(0);
    expect(left.some((k) => MODS.slice(0, 4).includes(k) && fragment(k, []) === undefined)).toBe(false);
    expect(stashSearch(all, { danger: true, wanted: true, tier: 10 }, MODS).text.length).toBeLessThanOrEqual(SEARCH_LIMIT);
  });

  it("nothing marked, any tier: nothing to paste", () => {
    expect(stashSearch(profile({}), ANY, MODS)).toEqual({ text: "", left: [] });
  });
});
