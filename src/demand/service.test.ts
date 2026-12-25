import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";

const { calls, stored } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value), removeItem() {} });
  return { stored, calls: { asked: [] as string[], gone: [] as string[], fail: "" } };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: async (command: string, about: any) => {
  calls.asked.push(command);
  if (calls.fail && command.startsWith("trade_")) throw calls.fail;
  if (command === "trade_search") return { id: "s", result: Array.from({ length: 50 }, (_, i) => `id${i}`) };
  if (command === "trade_fetch") return about.ids.map((id: string) => ({ id, gone: calls.gone.includes(id), listing: { price: { amount: 2, currency: "divine" } }, item: {} }));
  return [];
} }));
vi.mock("../market/prices", async (original) => ({ ...(await original<object>()), refreshPrices: async () => {} }));
afterAll(() => { vi.unstubAllGlobals(); });

import { reactive } from "vue";
import { prices } from "../market/prices";
import { STARTING_SETTINGS } from "../testing/starting-settings";
import { demandOf, noDemand } from "./demand";
import { demand, startDemand } from "./service";

let stop = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(calls, { asked: [], gone: [], fail: "" });
  Object.assign(demand, { data: noDemand(), problem: "" });
  prices.snapshot = { league: "Standard", fetchedAt: Date.now(), units: { exalted: 1, divine: 300, chaos: 10 }, values: {}, trends: {}, pages: {} } as never;
});
afterEach(() => { stop(); vi.useRealTimers(); });
function start(demandTracker: boolean) {
  const settings = reactive({ ...STARTING_SETTINGS, demandTracker, prices: { ...STARTING_SETTINGS.prices, league: "Standard" } });
  stop = startDemand(() => settings as never);
  return settings;
}
const minutes = (count: number) => vi.advanceTimersByTimeAsync(count * 60_000);
const asked = (command: string) => calls.asked.filter((one) => one === command).length;

it("asks for nothing while it is off", async () => {
  start(false);
  await minutes(10);
  expect(calls.asked).toEqual([]);
});
it("leaves the user's own searches room: ten in five minutes, of the site's thirty", async () => {
  start(true);
  await minutes(4.9);
  expect(asked("trade_search")).toBe(9);
  expect(asked("trade_fetch")).toBe(0);
});
it("asks for no more offers than half of what the site allows, and keeps what it saw", async () => {
  start(true);
  await minutes(58);
  calls.gone = ["id0", "id1", "id2"];
  expect(demand.data.samples).toHaveLength(21);
  await minutes(12);
  calls.asked = [];
  await minutes(5);
  expect(asked("trade_fetch")).toBeLessThanOrEqual(25);
  expect(demandOf(demand.data).find(({ kind }) => kind === "accessory.amulet")).toMatchObject({ gone: 3, of: 50, price: 600 });
  expect(JSON.parse(stored.get("garimpo.demand")!)).toEqual(demand.data);
  // In six hours, with room for the user's: the site allows 1000 and 600.
  calls.asked = [];
  await minutes(360);
  expect(asked("trade_fetch")).toBeLessThan(650);
  expect(asked("trade_search")).toBeLessThan(50);
}, 20_000);
it("waits as long as the site says, without calling it a problem; tells the others", async () => {
  calls.fail = "wait:300";
  start(true);
  await minutes(4);
  expect(asked("trade_search")).toBe(1);
  expect(demand.problem).toBe("");
  calls.fail = "site away";
  await minutes(2);
  expect(demand.problem).toContain("site away");
});
