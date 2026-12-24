import { describe, expect, it } from "vitest";
import catalogue from "../data/crafting-catalogue.json";
import { craftIdeas, QUIET, type IdeaMarket } from "./ideas";
import { EMOTIONS, inOrder, STACKS } from "./recipes";

type Entry = { name: string; directions?: string };
const known = new Map((Object.values(catalogue).filter(Array.isArray).flat() as Entry[]).map((entry) => [entry.name, entry]));

describe("the recipes", () => {
  it("of shards and splinters are the ones the game writes on them", () => {
    for (const { parts: [part], to } of STACKS) {
      const says = known.get(part!.name)?.directions ?? "";
      expect(says, to).toContain(`${part!.count} `);
      expect(says, to).toContain(to);
    }
    expect(known.get("Origin Spark")?.directions).toContain("combined with the Origin Cradle");
  });
  it("are of emotions the game has", () => {
    expect(EMOTIONS.filter((name) => !known.has(name))).toEqual([]);
  });
  it("make each kind of rune and essence better, and only what is on the market", () => {
    const names = ["Lesser Iron Rune", "Iron Rune", "Greater Iron Rune", "Perfect Iron Rune", "Lesser Mind Rune", "Regal Shard", "Lesser Essence of Haste", "Essence of Haste", "Perfect Essence of Haste"];
    expect(inOrder(names).map(({ parts, to }) => [parts, to])).toEqual([
      [[{ name: "Lesser Iron Rune", count: 3 }], "Iron Rune"], [[{ name: "Iron Rune", count: 3 }], "Greater Iron Rune"], [[{ name: "Lesser Essence of Haste", count: 3 }], "Essence of Haste"],
    ]);
  });
});

describe("the ideas", () => {
  const PRICES: Record<string, number> = { "Liquid Disgust": 20, "Liquid Despair": 75, "Concentrated Liquid Fear": 200, "Simulacrum Splinter": 1, Simulacrum: 330 };
  const market = (volumes: Record<string, number> = {}): IdeaMarket => ({ value: (name) => PRICES[name], volume: (name) => volumes[name] ?? 1000, trend: () => ({ change: 4, days: [] }) });
  const names = Object.keys(PRICES);

  it("say what each costs and gives", () => {
    const ideas = craftIdeas(names, market());
    expect(ideas.map(({ to, cost, profit }) => [to, cost, profit])).toEqual([["Simulacrum", 300, 30], ["Liquid Despair", 60, 15], ["Concentrated Liquid Fear", 225, -25]]);
    expect(ideas[1]).toMatchObject({ parts: [{ name: "Liquid Disgust", count: 3 }], margin: 25, change: 4 });
  });
  it("add up all that is used", () => {
    const value: Record<string, number> = { "Origin Spark": 224, "Origin Cradle": 101, "Origin Core": 409 };
    expect(craftIdeas(Object.keys(value), { ...market(), value: (name) => value[name] })).toMatchObject([{ to: "Origin Core", cost: 325, profit: 84 }]);
  });
  it("leave out what hardly anyone trades, on either side, and what loses far too much", () => {
    expect(craftIdeas(names, market({ "Liquid Disgust": QUIET - 1, Simulacrum: 0 })).map(({ to }) => to)).toEqual(["Concentrated Liquid Fear"]);
    expect(craftIdeas(names, { ...market(), value: (name) => (name === "Simulacrum" ? 200 : PRICES[name]) }).map(({ to }) => to)).not.toContain("Simulacrum");
  });
  it("are none without prices", () => {
    expect(craftIdeas([], market())).toEqual([]);
    expect(craftIdeas(names, { value: () => undefined, volume: () => 1000, trend: () => undefined })).toEqual([]);
  });
});
