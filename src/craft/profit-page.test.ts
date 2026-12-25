// @vitest-environment view
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { mounted, only, settled } from "../testing/mounted";
import { click } from "../testing/view-nodes";
import { STARTING_SETTINGS } from "../testing/starting-settings";

const { stored, asked, answers } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) });
  return { stored, asked: [] as string[], answers: {} as Record<string, (about: any) => unknown> };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: async (command: string, about: unknown) => { asked.push(command); return (answers[command] ?? (() => ({ entries: [] })))(about); } }));
vi.mock("../hunter/service", () => ({ refreshMarket: async () => {} }));
import { modData } from "../data/mod-data";
import { prices } from "../market/prices";
import { exchange } from "./ideas-now";
import { keepSeen } from "./seen-prices";
import CraftProfitPanel from "./CraftProfitPanel.vue";

afterAll(() => { vi.unstubAllGlobals(); });

/** In Exalted Orbs; all of it well traded, and for chaos (10 ex) at the same price. */
let league = 0;
function market(values: Record<string, number>, chaos = values) {
  const idOf = (name: string) => name.toLowerCase().replace(/ /g, "-");
  const trends = Object.fromEntries(Object.keys(values).map((name) => [name, { change: 6, days: [], volume: 5000 }]));
  const pages = Object.fromEntries(Object.keys(values).map((name) => [name, `liquid-emotions/${idOf(name)}`]));
  prices.snapshot = { league: `League ${++league}`, fetchedAt: league, values, units: { exalted: 1, divine: 300, chaos: 10 }, trends, pages };
  answers.price_pairs = ({ id }) => {
    const name = Object.keys(values).find((one) => idOf(one) === id)!;
    const pair = (unit: string, rate: number, worth: number) => ({ id: unit, rate: rate / worth, volumePrimaryValue: 10, history: [{ timestamp: "today", rate: rate / worth }] });
    return { core: { primary: "divine", rates: { exalted: 300, chaos: 30 } }, pairs: [pair("exalted", values[name]!, 1), pair("chaos", chaos[name]!, 10)] };
  };
  answers.trade_exchange = () => { throw "site away"; };
}
const open = async () => {
  const page = await mounted(CraftProfitPanel, { settings: STARTING_SETTINGS });
  await settled();
  return page;
};
// Vue looks for them to write in a field again.
vi.stubGlobal("document", { hidden: false, activeElement: null });
for (const root of ["Document", "ShadowRoot"]) vi.stubGlobal(root, class {});
beforeEach(() => { stored.clear(); asked.length = 0; });

it("shows what pays in every currency, and what loses when asked", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75, "Concentrated Liquid Fear": 200 });
  const { root, close } = await open();
  const lines = () => root.all("tbody").map(({ text }) => text);
  expect(lines()).toEqual([expect.stringMatching(/3 × Liquid Disgust → Liquid Despair.*20 ex.*75 ex.*Check in the game.*\+15 ex.*\+25\.0%/)]);
  await click(root.all("button", "more")[0]!);
  expect(lines()).toHaveLength(2);
  expect(lines()[1]).toMatch(/Loses.*-25 ex/);
  close();
});

it("doesn't call profit what one of the currencies eats", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 }, { "Liquid Disgust": 25, "Liquid Despair": 75 });
  const { root, close } = await open();
  expect(only(root.all("tbody")).text).toContain("Tight");
  expect(root.text).toContain("None pays for sure at the moment");
  close();
});

it("asks for the prices of this minute only for the recipe opened, and says when it can't", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  const { root, close } = await open();
  expect(asked).not.toContain("trade_exchange");
  await click(only(root.all("button", "check")));
  await settled();
  expect(asked.filter((command) => command === "trade_exchange")).toHaveLength(1);
  expect(only(root.all("p", "live")).text).toMatch(/On the trade site.*site away/);
  // The hourly prices stand until then: 60 ex, sold for 75.
  expect(only(root.all("p", "result")).text).toMatch(/Cost 60 ex, sale 75 ex:.*\+15 ex.*gold/);
  close();
});

it("counts with what was read in the game, and says what is still to be read", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  const { root, close } = await open();
  await click(only(root.all("button", "check")));
  await settled();
  expect(only(root.all("p", "tip")).text).toContain("Alt + B");
  const { league } = prices.snapshot!;
  const read = (name: string, side: "buy" | "sell", price: number) => keepSeen(league, { name, side, price: { unit: "chaos", price, at: Date.now() } });
  // Sold for 65 ex, and not 75.
  read("Liquid Despair", "sell", 6.5);
  await settled();
  expect(only(root.all("ul", "game")).text).toMatch(/Buy: I Want Liquid Disgust.*not read yet.*Sell.*I Have Liquid Despair.*read in the game at/);
  expect(only(root.all("tbody")).text).toMatch(/Check in the game.*\+5 ex/);
  read("Liquid Disgust", "buy", 2);
  await settled();
  expect(only(root.all("tbody")).text).toMatch(/Pays.*\+5 ex/);
  expect([...root.all("p", "tip"), ...root.all("p", "live")]).toEqual([]);
  expect(only(root.all("p", "order")).text).toMatch(/3 Liquid Disgust|6 Liquid Disgust for/);
  read("Liquid Despair", "sell", 5);
  await settled();
  await click(only(root.all("button", "more")));
  expect(only(root.all("tbody")).text).toMatch(/Loses.*-10 ex/);
  close();
});

it("doesn't call the averages a price of the trade site", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  answers.trade_exchange = ({ query }) => ({ total: 1, result: { a: { id: "a", listing: { account: { name: "a" }, offers: [{ exchange: { currency: "divine", amount: 5 }, item: { currency: query.query.want[0], amount: 1, stock: 20 } }] } } } });
  const { root, close } = await open();
  await click(only(root.all("button", "check")));
  await settled();
  expect(only(root.all("p", "live")).text).toContain("nobody sells near the real price");
  expect(only(root.all("p", "live")).text).not.toContain("costs");
  close();
});

it("asks again each minute while it is open, says where the margin went", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  const selling: Record<string, number> = { "Liquid Disgust": 20, "Liquid Despair": 75 };
  answers.trade_exchange = ({ query }) => {
    const id: string = query.query.want[0];
    const price = Object.entries(selling).find(([name]) => modData.exchange![name] === id)![1];
    return { total: 1, result: { a: { id: "a", listing: { account: { name: "a" }, offers: [{ exchange: { currency: "exalted", amount: price }, item: { currency: id, amount: 1, stock: 20 } }] } } } };
  };
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    const { root, close } = await open();
    const asks = () => asked.filter((command) => command === "trade_exchange").length;
    await click(only(root.all("button", "check")));
    await settled();
    expect(only(root.all("p", "live")).text).toMatch(/costs 60 ex, sells for 75 ex.*\+25\.0%/);
    selling["Liquid Despair"] = 66;
    vi.advanceTimersByTime(60_000);
    await settled();
    expect(asks()).toBe(4);
    expect(only(root.all("p", "live")).text).toMatch(/\+10\.0%.*▼ was \+25\.0%/);
    await click(only(root.all("button", "check")));
    vi.advanceTimersByTime(300_000);
    await settled();
    expect(asks()).toBe(4);
    close();
  } finally {
    vi.useRealTimers();
  }
});

it("follows an idea as a craft that sells at the market's price", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  const { root, close } = await open();
  await click(only(root.all("button", "check")));
  await click(only(root.all("button", "follow")));
  expect(only(root.all("article")).text).toMatch(/60 ex.*75 ex.*\+15 ex/);
  expect(root.all("button", "follow")).toEqual([]);
  expect(JSON.parse(stored.get("garimpo.craftProfit")!)).toMatchObject([{ materials: [{ name: "Liquid Disgust", count: 3 }], result: "Liquid Despair" }]);
  close();
});

it("says so when some prices don't come, and nothing at all without any", async () => {
  market({ "Liquid Disgust": 20, "Liquid Despair": 75 });
  answers.price_pairs = () => { throw "away"; };
  let page = await open();
  expect(page.root.text).toContain("Some prices didn't come");
  page.close();
  prices.snapshot = null;
  exchange.failed = false;
  page = await open();
  expect(page.root.all("section", "ideas")).toEqual([]);
  page.close();
});
