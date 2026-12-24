// @vitest-environment view
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { mounted, only } from "../testing/mounted";
import { click } from "../testing/view-nodes";

const { stored } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) });
  return { stored };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: async () => ({ entries: [] }) }));
vi.mock("../hunter/service", () => ({ refreshMarket: async () => {} }));
import { prices } from "../market/prices";
import CraftProfitPanel from "./CraftProfitPanel.vue";

afterAll(() => { vi.unstubAllGlobals(); });

/** In Exalted Orbs; all of it well traded. */
function market(values: Record<string, number>) {
  const trends = Object.fromEntries(Object.keys(values).map((name) => [name, { change: 6, days: [], volume: 5000 }]));
  prices.snapshot = { league: "Standard", fetchedAt: 1, values, units: { exalted: 1, divine: 300 }, trends };
}
const open = () => mounted(CraftProfitPanel, { settings: {} });
beforeEach(() => { stored.clear(); });

it("shows what pays, and the rest when asked", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75, "Concentrated Liquid Fear": 200 });
  const { root, close } = await open();
  const lines = () => only(root.all("tbody")).all("tr").map(({ text }) => text);
  expect(lines()).toEqual([expect.stringMatching(/3 × Liquid Disgust → Liquid Despair.*60.*75.*\+15 ex.*\+25\.0%/)]);
  await click(root.all("button", "more")[0]!);
  expect(lines()).toHaveLength(2);
  expect(lines()[1]).toMatch(/-25 ex/);
  close();
});

it("follows an idea as a craft that sells at the market's price", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  const { root, close } = await open();
  await click(only(root.all("button", "follow")));
  expect(only(root.all("article")).text).toMatch(/60 ex.*75 ex.*\+15 ex/);
  expect(root.all("button", "follow")).toEqual([]);
  expect(JSON.parse(stored.get("garimpo.craftProfit")!)).toMatchObject([{ materials: [{ name: "Liquid Disgust", count: 3 }], result: "Liquid Despair" }]);
  close();
});

it("says so when nothing pays, and nothing at all without prices", async () => {
  market({ "Liquid Disgust": 30, "Liquid Despair": 75 });
  let page = await open();
  expect(page.root.text).toContain("None pays at the moment.");
  page.close();
  prices.snapshot = null;
  page = await open();
  expect(page.root.all("section", "ideas")).toEqual([]);
  page.close();
});
