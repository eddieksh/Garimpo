// @vitest-environment view
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { type Component } from "vue";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { click, createViewApp, ViewNode } from "./view-nodes";

const calls = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(), currency: "aug" };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: calls.invoke }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: vi.fn() }));
beforeAll(() => { vi.stubGlobal("document", { activeElement: null }); });
afterAll(() => { vi.unstubAllGlobals(); });

const listing = (id: string) => ({ id, listing: { price: { amount: 1, currency: calls.currency }, account: { name: `S${Number(id) % 15}#1` }, indexed: "2026-12-22T00:00:00Z" }, item: { typeLine: "x", ilvl: 80 } });
beforeEach(() => {
  calls.currency = "aug";
  calls.invoke.mockReset();
  calls.invoke.mockImplementation(async (command: string, args: any) => {
    if (command === "trade_search") return { id: "s1", total: 500, result: Array.from({ length: 40 }, (_, i) => String(i)) };
    if (command === "trade_fetch") return args.ids.map(listing);
    return false;
  });
});

const { default: TradePanel } = await import("./TradePanel.vue");
const { readItem } = await import("../mod-data");
const { uniques } = await import("../market/uniques");
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
async function open(copied: string) {
  const root = new ViewNode("root");
  const app = createViewApp(TradePanel as Component, { item: readItem(copied), league: "Standard" });
  const problems: string[] = [];
  app.config.warnHandler = (message) => problems.push(message);
  app.config.errorHandler = (error) => problems.push(String(error));
  app.mount(root);
  await flush();
  if (problems.length) throw new Error(problems[0]);
  return { root, problems, close: () => app.unmount() };
}
const searches = () => calls.invoke.mock.calls.filter(([c]) => c === "trade_search").map(([, args]) => (args as any).query.query);
const unique = (name: string, exalted: number) => ({ name, base: "Heavy Belt", exalted, change: 12, days: [0, 4, 12], listings: 9, page: "" });
const belt = "Item Class: Belts\nRarity: Unique\nHeavy Belt\n--------\nItem Level: 80\n--------\nUnidentified";

it("searches once, leaves mirrored items out, and warns about odd currencies", async () => {
  const { root, problems, close } = await open(rareGloves);
  expect(searches().length).toBe(1);
  expect(searches()[0].filters.misc_filters.filters.mirrored).toEqual({ option: "false" });
  const warning = root.all("p", "fixed");
  expect(warning.length).toBe(1);
  calls.currency = "exalted";
  await click(warning[0].all("button")[0]);
  await flush();
  expect(searches()[1].filters.trade_filters.filters.price).toEqual({ option: "exalted_divine" });
  expect(root.all("p", "fixed").length).toBe(0);
  expect(problems).toEqual([]);
  close();
});

it("an unidentified unique waits for the choice, then searches that unique", async () => {
  uniques.snapshot = { league: "Standard", fetchedAt: Date.now(), items: [unique("Ryslatha's Coil", 5), unique("Headhunter", 900)] };
  const { root, problems, close } = await open(belt);
  expect(searches().length).toBe(0);
  const choices = root.all("section", "possible")[0].all("button");
  expect(choices.length).toBe(2);
  await click(choices[0]);
  await flush();
  expect(searches().map((q) => [q.name, q.type])).toEqual([["Headhunter", "Heavy Belt"]]);
  expect(root.all("p", "market").length).toBe(1);
  expect(problems).toEqual([]);
  close();
});

it("the only unique of a base is chosen by itself", async () => {
  uniques.snapshot = { league: "Standard", fetchedAt: Date.now(), items: [unique("Headhunter", 900)] };
  const { close } = await open(belt);
  expect(searches().map((q) => q.name)).toEqual(["Headhunter"]);
  close();
});
