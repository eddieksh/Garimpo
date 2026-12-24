// @vitest-environment view
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { mounted, only, settled } from "../testing/mounted";
import { click } from "../testing/view-nodes";
import { STARTING_SETTINGS } from "../testing/starting-settings";

const { stored, asked } = vi.hoisted(() => {
  const stored = new Map<string, string>();
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => stored.set(key, value), removeItem: (key: string) => stored.delete(key) });
  return { stored, asked: [] as string[] };
});
/** In Exalted Orbs. */
const VALUES: Record<string, number> = { "Liquid Envy": 6, "Liquid Disgust": 24, "Liquid Despair": 100 };
const idOf = (name: string) => name.toLowerCase().replace(/ /g, "-");
vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (command: string, { id }: { id?: string } = {}) => {
    asked.push(command);
    if (command !== "price_pairs") throw "away";
    const rate = VALUES[Object.keys(VALUES).find((name) => idOf(name) === id)!]! / 10;
    return { core: { primary: "divine", rates: { exalted: 300, chaos: 30 } }, pairs: [{ id: "chaos", rate, volumePrimaryValue: 100, history: [{ timestamp: "today", rate }] }] };
  },
}));
import { prices } from "../market/prices";
import LiveCraft from "./LiveCraft.vue";
import { exchange } from "./ideas-now";
import { keepSeen, readSeen } from "./seen-prices";

afterAll(() => { vi.unstubAllGlobals(); });
let league = 0;
beforeEach(() => {
  stored.clear();
  readSeen(null);
  asked.length = 0;
  prices.error = "";
  Object.assign(exchange, { league: "", pairs: {}, failed: false });
  const names = Object.keys(VALUES);
  prices.snapshot = {
    league: `Live ${++league}`, fetchedAt: Date.now(), values: VALUES, units: { exalted: 1, divine: 300, chaos: 10 },
    trends: Object.fromEntries(names.map((name) => [name, { change: 1, days: [], volume: 5000 }])), pages: Object.fromEntries(names.map((name) => [name, `liquid-emotions/${idOf(name)}`])),
  };
});
const open = async (changes = {}, visible = true) => {
  const page = await mounted(LiveCraft, { settings: { ...STARTING_SETTINGS, ...changes }, visible });
  await settled();
  return page;
};
const read = async (name: string, side: "buy" | "sell", price: number, ago = 0) => {
  keepSeen(prices.snapshot!.league, { name, side, price: { unit: "chaos", price, at: Date.now() - ago } });
  await settled();
};

it("shows the best recipe by itself, and what to open in the game", async () => {
  const { root, close } = await open();
  expect(root.text).toMatch(/3 × Liquid Disgust → Liquid Despair.*Check in the game.*average/);
  expect(only(root.all("p", "hint")).text).toBe("In the exchange, open Liquid Disgust ← Chaos Orb and press Alt");
  await click(root.all("button")[1]!);
  expect(root.text).toContain("→ Liquid Disgust");
  close();
});

it("follows what is read in the game, down to the loss", async () => {
  const { root, close } = await open();
  await read("Liquid Envy", "buy", 1 / 1.73);
  expect(root.text).toContain("3 × Liquid Envy → Liquid Disgust");
  expect(only(root.all("p", "hint")).text).toContain("open Chaos Orb ← Liquid Disgust");
  // Also bought for another recipe, but sold it belongs to this one.
  await read("Liquid Disgust", "sell", 1.6);
  expect(root.text).toMatch(/-7.7%.*Loses.*1\.73 : 1.*game, now.*1\.60 : 1.*game, now/);
  expect([...root.all("p", "hint"), ...root.all("p", "order")]).toEqual([]);
  await read("Liquid Disgust", "sell", 2.1);
  expect(root.text).toMatch(/\+21.*Pays.*Buy 36 for 21 chaos.*Sell 12 for 25 chaos.*\+4/);
  close();
});

it("opens on what was read last, even if it loses, and lets the user go on", async () => {
  await read("Liquid Envy", "buy", 1 / 1.73);
  await read("Liquid Disgust", "sell", 1.6);
  const { root, close } = await open();
  expect(root.text).toMatch(/3 × Liquid Envy → Liquid Disgust.*-7.7%/);
  await click(root.all("button")[1]!);
  expect(root.text).toContain("→ Liquid Despair");
  close();
});

it("asks for another read once a price is five minutes old", async () => {
  const { root, close } = await open();
  await read("Liquid Envy", "buy", 0.5);
  await read("Liquid Disgust", "sell", 2.4, 6 * 60_000);
  expect(root.text).toContain("game, 6 min ago");
  expect(only(root.all("p", "hint")).text).toContain("Chaos Orb ← Liquid Disgust");
  close();
});

it("asks for nothing while the bar isn't seen, and says how to turn the reading on", async () => {
  const hidden = await open({}, false);
  expect(asked).toEqual([]);
  expect(hidden.root.text).toContain("Loading prices");
  hidden.close();
  const off = await open({ screenRead: false });
  expect(off.root.text).toContain("Turn on “Read the screen”");
  off.close();
  const noAlt = await open({ groundOnAlt: false });
  expect(only(noAlt.root.all("p", "hint")).text).toContain(`press ${STARTING_SETTINGS.shortcuts.screenRead.label}`);
  noAlt.close();
});
