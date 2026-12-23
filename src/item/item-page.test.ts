// @vitest-environment view
import { beforeAll, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { click, createViewApp, enter, ViewNode } from "../testing/view-nodes";
import boots from "./fixtures/rare-boots.txt?raw";
import crossbow from "./fixtures/rare-crossbow.txt?raw";
import { readItem } from "./item";
import type { ItemRules, RuleRanges } from "./tier-rules";

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: globalThis, addEventListener: () => {}, localStorage: { getItem: () => null, setItem: () => {} },
    ResizeObserver: class { observe() {} disconnect() {} },
  });
});
import ItemView from "./ItemView.vue";
import TierMarks from "./TierMarks.vue";
beforeAll(() => { Object.assign(globalThis, { document: { activeElement: null } }); });

type Said = [event: string, ...values: unknown[]];
function show(component: object, props: object) {
  const root = new ViewNode("root");
  const said: Said[] = [];
  const hear = Object.fromEntries(["Rules", "SaveGear", "Frame", "Change"].map((name) => [`on${name}`, (...values: unknown[]) => said.push([name, ...values])]));
  createViewApp({ render: () => h(component, { ...props, ...hear }) }).mount(root);
  return { root, said };
}
const every = (node: ViewNode): ViewNode[] => [node, ...node.children.flatMap(every)];
const button = (root: ViewNode, says: string) => every(root).find((node) => node.tag === "button" && (node.text.includes(says) || node.children.some(({ props }) => props.alt === says)))!;
const item = readItem(boots)!;

describe("the item page", () => {
  it("picks one currency at a time, and says what it does", async () => {
    const { root } = show(ItemView, { item, currencyBar: true, showChances: true, defaultCurrencies: ["exalted"] });
    // Three prefixes and three suffixes: an Exalted Orb has no room.
    expect(root.text).not.toContain("Removes one of your 6 modifiers");
    await click(button(root, "Chaos Orb"));
    expect(root.text).toContain("Removes one of your 6 modifiers at random");
    expect(root.text).toContain("Picked currencies can add");
    await click(button(root, "Orb of Annulment"));
    expect(button(root, "Chaos Orb").props["aria-pressed"]).toBe(false);
    expect(root.text).not.toContain("Picked currencies can add");
  });

  it("shows what may roll again once a currency is asked for, even when it is left out", async () => {
    const { root } = show(ItemView, { item, currencyBar: true, hidden: ["possible"], defaultCurrencies: [] });
    expect(root.text).not.toContain("Can roll by replacing");
    await click(button(root, "Chaos Orb"));
    expect(root.text).toContain("Picked currencies can add");
  });

  it("opens the comparison at once when that is what was asked", () => {
    const worn = boots.replace("Gloom March", "Old March");
    const { root } = show(ItemView, { item, itemText: boots, compare: true, compareNow: true, myGear: { Boots: worn }, defaultCurrencies: [] });
    expect(root.text).toContain("Mine: Old March");
    expect(show(ItemView, { item, itemText: boots, compare: true, compareNow: true, defaultCurrencies: [] }).root.text).toContain("No gear saved for this slot yet");
  });

  it("asks where a weapon is worn before it saves it", async () => {
    const { root, said } = show(ItemView, { item: readItem(crossbow)!, itemText: crossbow, compare: true, defaultCurrencies: [] });
    await click(button(root, "This is my gear…"));
    await click(button(root, "Set 2"));
    expect(said).toContainEqual(["SaveGear", "Weapon 2", crossbow]);
  });

  it("opens the rule of a modifier, and saves it for what it is for", async () => {
    const rules: ItemRules = { mode: "perType", rules: [] };
    const { root, said } = show(ItemView, { item, rules, defaultCurrencies: [] });
    const modifier = root.all("li", "ruled")[0]!;
    // Elsewhere, a press takes hold of the overlay to move it: see CONTROLS in overlay/window.ts.
    expect(modifier.props.role).toBe("button");
    await click(modifier);
    await click(button(root, "★"));
    const [, saved] = said.find(([event]) => event === "Rules") as [string, ItemRules];
    expect(saved.mode).toBe("perType");
    expect(saved.rules).toMatchObject([{ itemClass: "Boots", good: [] }]);
  });
});

describe("the marks of a modifier's tiers", () => {
  const last = (said: Said[]) => said[said.length - 1]![1] as RuleRanges;

  it("takes one box as that tier, two as a range, and none as every tier", async () => {
    const { root, said } = show(TierMarks, { tiers: 3 });
    const [from, to] = root.all("span", "good")[0]!.all("input");
    await enter(from!, "2");
    expect(last(said).good).toEqual([2, 2]);
    await enter(to!, "4");
    expect(last(said).good).toEqual([2, 4]);
    await enter(from!, "");
    expect(last(said).good).toEqual([4, 4]);
    await enter(to!, "");
    expect(last(said).good).toEqual([]);
    await click(button(root, "★"));
    expect(last(said).good).toBeNull();
  });

  it("keeps what was just typed when another mark is pressed", async () => {
    const { root, said } = show(TierMarks, { tiers: 2, ranges: { low: [5, 9] } });
    await enter(root.all("span", "points")[0]!.all("input")[0]!, "12,5");
    await click(button(root, "⚠"));
    expect(last(said)).toEqual({ low: [5, 9], score: 12.5, fair: [] });
    await click(button(root, "per tier"));
    await enter(root.all("label")[1]!.all("input")[0]!, "7");
    expect(last(said).scores).toEqual([null, 7]);
  });
});
