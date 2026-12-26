// @vitest-environment view
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { type Component } from "vue";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { click, createViewApp, ViewNode } from "../testing/view-nodes";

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
const { readItem } = await import("../item/item");
const { uniques } = await import("../market/uniques");
const { prices } = await import("../market/prices");
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
async function open(copied: string, league = "Standard") {
  const root = new ViewNode("root");
  const app = createViewApp(TradePanel as Component, { item: readItem(copied), league });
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

it("nothing is searched before the league is known, and the panel says why", async () => {
  const { root, close } = await open(rareGloves, "");
  expect(searches()).toEqual([]);
  expect(root.all("p", "error")).toHaveLength(1);
  close();
});

it("an unidentified unique is priced as such; what it may be is one click away", async () => {
  for (const known of [[unique("Ryslatha's Coil", 5), unique("Headhunter", 900)], [unique("Headhunter", 900)]]) {
    calls.invoke.mockClear();
    uniques.snapshot = { league: "Standard", fetchedAt: Date.now(), items: known };
    const { root, problems, close } = await open(belt);
    expect(searches().map((q) => [q.name, q.type, q.filters.misc_filters.filters.identified])).toEqual([[undefined, "Heavy Belt", { option: "false" }]]);
    expect(root.all("h2")[0].text).toContain("unidentified");
    expect(root.all("p", "market")).toHaveLength(0);
    const choices = root.all("section", "possible")[0].all("button");
    expect(choices.length).toBe(known.length + 1);
    await click(choices[1]);
    await flush();
    const [, chosen] = searches();
    expect([chosen.name, chosen.type, chosen.filters.misc_filters.filters.identified]).toEqual(["Headhunter", "Heavy Belt", undefined]);
    expect(root.all("p", "market").length).toBe(1);
    expect(problems).toEqual([]);
    close();
  }
});

const button = (root: ViewNode, text: string) => root.all("button").find((b) => b.text.includes(text))!;
it("a change puts the prices away until the next search; a tab searches at once", async () => {
  calls.currency = "exalted";
  const { root, problems, close } = await open(rareGloves);
  expect(root.all("table", "listings").length).toBe(1);
  await click(button(root, "Any: Gloves"));
  await flush();
  expect([searches().length, root.all("table", "listings").length]).toEqual([1, 0]);
  await click(root.all("button", "primary")[0]);
  await flush();
  expect([searches()[1].type, root.all("table", "listings").length]).toEqual(["Utility Wraps", 1]);
  await click(button(root, "Base for crafting"));
  await flush();
  expect(searches()[2].stats[0].filters).toEqual([]);
  expect(searches()[2].filters.type_filters.filters.ilvl).toEqual({ min: 71 });
  expect(problems).toEqual([]);
  close();
});

it("few items found: the same search from lower values, on one click", async () => {
  const usual = calls.invoke.getMockImplementation()!;
  calls.invoke.mockImplementation(async (command: string, args: any) => (command === "trade_search" ? { id: "s", total: 2, result: ["1", "2"] } : usual(command, args)));
  const { root, problems, close } = await open(rareGloves);
  expect(searches()[0].filters.equipment_filters.filters.ev).toEqual({ min: 361 });
  await click(root.all("p", "few-found")[0].all("button")[0]);
  await flush();
  expect(searches()[1].filters.equipment_filters.filters.ev).toEqual({ min: 301 });
  expect(problems).toEqual([]);
  close();
});

it("the hidden stats and the counted modifiers show when asked, and only then", async () => {
  const { root, problems, close } = await open(rareGloves);
  const labels = () => root.all("div", "stat").map((d) => d.text);
  expect(labels().some((l) => l.includes("to Evasion Rating"))).toBe(false);
  const [box] = root.all("div", "switches")[0].all("label").filter((l) => l.text.includes("Modifiers (")).flatMap((l) => l.all("input"));
  (box.props["onUpdate:modelValue"] as (v: boolean) => void)(true);
  await flush();
  expect(labels().some((l) => l.includes("to Evasion Rating"))).toBe(true);
  expect(problems).toEqual([]);
  close();
});

it("suggests the note to sell at, and copies it", async () => {
  calls.currency = "exalted";
  prices.snapshot = { league: "Standard", fetchedAt: Date.now(), units: { exalted: 1, divine: 50 }, values: {} } as any;
  const { root, close } = await open(`${rareGloves.trimEnd()}\n--------\nNote: ~b/o 1 divine`);
  await flush();
  expect(root.all("p", "own-price")[0].text).toContain("above the typical price");
  const notes = root.all("p", "sell")[0].all("button");
  expect(notes.map((n) => n.all("code")[0].text)).toEqual(["~b/o 1 exalted"]);
  await click(notes[0]);
  await flush();
  expect(calls.invoke.mock.calls.slice(-1)[0]).toEqual(["copy_price_note", { note: "~b/o 1 exalted" }]);
  expect(root.all("p", "sell")[0].text).toContain("Copied");
  prices.snapshot = null;
  close();
});
