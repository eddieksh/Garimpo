import { describe, expect, it } from "vitest";
import catalogue from "../data/crafting-catalogue.json";
import { craftIdeas, QUIET, type IdeaMarket } from "./ideas";
import { EMOTIONS, inOrder, STACKS } from "./recipes";

type Entry = { name: string; directions?: string };
const known = new Map((Object.values(catalogue).filter(Array.isArray).flat() as Entry[]).map((entry) => [entry.name, entry]));

describe("the recipes", () => {
  it("of shards and splinters are the ones the game writes on them", () => {
    for (const { from, count, to } of STACKS) {
      const says = known.get(from)?.directions ?? "";
      expect(says, from).toContain(`${count} `);
      expect(says, from).toContain(to);
    }
  });
  it("are of emotions the game has", () => {
    expect(EMOTIONS.filter((name) => !known.has(name))).toEqual([]);
  });
  it("make each kind of rune better, and only what is on the market", () => {
    const names = ["Lesser Iron Rune", "Iron Rune", "Greater Iron Rune", "Perfect Iron Rune", "Lesser Mind Rune", "Regal Shard"];
    expect(inOrder(names)).toEqual([{ from: "Lesser Iron Rune", count: 3, to: "Iron Rune" }, { from: "Iron Rune", count: 3, to: "Greater Iron Rune" }]);
  });
});

describe("the ideas", () => {
  const PRICES: Record<string, number> = { "Liquid Disgust": 20, "Liquid Despair": 75, "Concentrated Liquid Fear": 200, "Simulacrum Splinter": 1, Simulacrum: 330 };
  const market = (volumes: Record<string, number> = {}): IdeaMarket => ({ value: (name) => PRICES[name], volume: (name) => volumes[name] ?? 1000, trend: () => ({ change: 4, days: [] }) });
  const names = Object.keys(PRICES);

  it("say what each costs and gives, what is worth most first", () => {
    const ideas = craftIdeas(names, market());
    expect(ideas.map(({ to, cost, profit }) => [to, cost, profit])).toEqual([["Liquid Despair", 60, 15], ["Simulacrum", 300, 30], ["Concentrated Liquid Fear", 225, -25]]);
    expect(ideas[0]).toMatchObject({ from: "Liquid Disgust", count: 3, margin: 25, change: 4 });
  });
  it("put a smaller margin first where far more is traded", () => {
    expect(craftIdeas(names, market({ Simulacrum: 9000, "Simulacrum Splinter": 9000 }))[0]!.to).toBe("Simulacrum");
  });
  it("leave out what hardly anyone trades, on either side", () => {
    expect(craftIdeas(names, market({ "Liquid Disgust": QUIET - 1, Simulacrum: 0 })).map(({ to }) => to)).toEqual(["Concentrated Liquid Fear"]);
  });
  it("are none without prices", () => {
    expect(craftIdeas([], market())).toEqual([]);
    expect(craftIdeas(names, { value: () => undefined, volume: () => 1000, trend: () => undefined })).toEqual([]);
  });
});
