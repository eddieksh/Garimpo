import { afterAll, beforeEach, expect, it, vi } from "vitest";

const { calls } = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  return { calls: { game: true, asked: [] as string[], offers: [] as any[], result: 75 } };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: async (command: string, about: any) => {
  calls.asked.push(command);
  if (command === "game_open") return calls.game;
  if (command === "hunter_alert") return void calls.offers.push(about.offer);
  if (command !== "price_pairs") return [];
  const rate = about.id === "liquid-despair" ? calls.result : 20;
  return { core: { primary: "divine", rates: { exalted: 300, chaos: 30 } }, pairs: [{ id: "exalted", rate, volumePrimaryValue: 1000, history: [] }] };
} }));
afterAll(() => { vi.unstubAllGlobals(); });

import { reactive } from "vue";
import { prices } from "../market/prices";
import { STARTING_SETTINGS } from "../testing/starting-settings";
import { craftNews, startCraftAlerts } from "./craft-alert";
import { exchange } from "./ideas-now";
import type { CheckedIdea } from "./pairs";

const idea = (to: string, verdict: CheckedIdea["verdict"], margin: number, real?: object) => ({ to, verdict, margin, parts: [], ways: [], ...(real && { real }) }) as unknown as CheckedIdea;
const names = (ideas: CheckedIdea[]) => ideas.map(({ to }) => to);

it("tells a recipe once, until its profit is gone", () => {
  const first = craftNews([idea("Fear", "check", 25), idea("Core", "thin", 6)], new Set());
  expect(names(first.news)).toEqual(["Fear"]);
  expect(craftNews([idea("Fear", "check", 30)], first.told).news).toEqual([]);
  // It hovers, or its prices didn't come.
  const hovering = craftNews([idea("Fear", "thin", 12)], first.told), missing = craftNews([], first.told);
  for (const { told } of [hovering, missing]) expect(craftNews([idea("Fear", "check", 25)], told).news).toEqual([]);
  const gone = craftNews([idea("Fear", "loses", -3)], first.told);
  expect(names(craftNews([idea("Fear", "check", 25)], gone.told).news)).toEqual(["Fear"]);
});
it("leaves alone what the user read in the game, and never makes a list", () => {
  expect(craftNews([idea("Fear", "pays", 25, {})], new Set()).news).toEqual([]);
  expect(craftNews([..."abcde"].map((name) => idea(name, "check", 25)), new Set()).news).toHaveLength(3);
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
beforeEach(() => {
  Object.assign(calls, { game: true, asked: [], offers: [], result: 75 });
  Object.assign(exchange, { league: "", pairs: {} });
  const all = ["Liquid Disgust", "Liquid Despair"], idOf = (name: string) => name.toLowerCase().replace(" ", "-");
  prices.snapshot = {
    league: "Standard", fetchedAt: Date.now(), units: { exalted: 1, divine: 300, chaos: 10 }, values: { "Liquid Disgust": 20, "Liquid Despair": 75 },
    trends: Object.fromEntries(all.map((name) => [name, { change: 1, days: [], volume: 5000 }])), pages: Object.fromEntries(all.map((name) => [name, `liquid-emotions/${idOf(name)}`])),
  } as never;
  prices.leagues = [{ name: "Standard", displayName: "Standard", hardcore: false, indexed: true }];
});
const start = (craftAlert: boolean) => {
  const settings = reactive({ ...STARTING_SETTINGS, craftAlert, prices: { ...STARTING_SETTINGS.prices, league: "Standard" } });
  return { settings, stop: startCraftAlerts(() => settings as never) };
};

it("asks for nothing while it is off, or the game is closed", async () => {
  const off = start(false);
  await settle();
  expect(calls.asked).toEqual([]);
  off.stop();
  calls.game = false;
  const closed = start(true);
  await settle();
  expect(calls.asked).toEqual(["game_open"]);
  closed.stop();
});
it("says over the game what to buy and what it sells for, as averages", async () => {
  const { settings, stop } = start(false);
  settings.craftAlert = true;
  await settle();
  expect(calls.offers).toHaveLength(1);
  expect(calls.offers[0]).toMatchObject({ alert: true, token: "", title: "→ Liquid Despair", price: "Buy at 20, sell at 75 ex", off: "+25.0%" });
  expect(calls.offers[0].detail).toMatch(/^3 × Liquid Disgust · averages of .*: check in the exchange$/);
  stop();
});
