import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import type { Settings } from "../options/settings";
import { LISTS, type Overview, type Snapshot } from "./poe-ninja";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../shell/debug", () => ({ debugLog: () => {} }));

const kept = new Map<string, string>();
const listeners: ((event: { key: string }) => void)[] = [];
const LEAGUES = [
  { name: "Hardcore Runes", hardcore: true, indexed: true }, { name: "Standard", hardcore: false, indexed: false },
  { name: "Runes", hardcore: false, indexed: true, url: "runes" }, { name: "Early Access Old", hardcore: false, indexed: true },
];
const CURRENCY: Overview = {
  items: [{ id: "exalted", name: "Exalted Orb", detailsId: "exalted-orb" }, { id: "divine", name: "Divine Orb", detailsId: "divine-orb" }, { id: "wisdom", name: "Scroll of Wisdom" }],
  lines: [
    { id: "exalted", primaryValue: 2 }, { id: "divine", primaryValue: 500, volumePrimaryValue: 9000, sparkline: { totalChange: -3.5, data: [0, null, -3.5] } },
    { id: "wisdom", primaryValue: 0 }, { id: "nobody", primaryValue: 7 },
  ],
};
/** What poe.ninja answers: `CURRENCY` in the first list, and one thing in each other one. */
function answer({ fails = [] as string[], leagues = LEAGUES as unknown } = {}) {
  invoke.mockImplementation(async (command: string, { league, category }: { league: string; category: string } = { league: "", category: "" }) => {
    if (command === "price_leagues") {
      if (leagues instanceof Error) throw leagues;
      return leagues;
    }
    if (fails.includes(category)) throw new Error("offline");
    return category === "Currency" ? CURRENCY : { items: [{ id: category, name: `${category} of ${league}`, detailsId: "it" }], lines: [{ id: category, primaryValue: 4 }] };
  });
}
const asked = (command: string) => invoke.mock.calls.filter(([name]) => name === command).length;
const inLeague = (league: string, enabled = true) => ({ enabled, league }) as Settings["prices"];
const snapshot = (league: string, fetchedAt = Date.now()): Snapshot => ({ league, fetchedAt, values: { Thing: 6 }, units: { exalted: 2, divine: 500 }, categories: LISTS.length, trends: {}, pages: {} });

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: 1_000_000_000 });
  invoke.mockReset();
  kept.clear();
  listeners.length = 0;
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value), removeItem: (key: string) => kept.delete(key) });
  vi.stubGlobal("window", { addEventListener: (_: string, listener: (event: { key: string }) => void) => listeners.push(listener) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the league's prices", () => {
  it("come from every list, those that aren't prices left out, and are kept", async () => {
    answer();
    const { ninjaUrl, prices, refreshPrices } = await import("./prices");
    await refreshPrices(inLeague(""));
    expect(asked("price_overview")).toBe(LISTS.length);
    expect(prices.error).toBe("");
    const now = prices.snapshot!;
    expect(now).toMatchObject({ league: "Runes", fetchedAt: Date.now(), units: { exalted: 2, divine: 500 }, trends: { "Divine Orb": { change: -3.5, days: [0, null, -3.5], volume: 9000 } } });
    expect(Object.keys(now.values).sort()).toEqual(["Divine Orb", "Exalted Orb", ...LISTS.slice(1).map((list) => `${list} of Runes`)].sort());
    expect(JSON.parse(kept.get("garimpo.prices")!)).toEqual(JSON.parse(JSON.stringify(now)));
    expect(ninjaUrl("Divine Orb")).toBe("https://poe.ninja/poe2/economy/runes/currency/divine-orb");
    expect(ninjaUrl("Ritual of Runes")).toBe("https://poe.ninja/poe2/economy/runes/omens/it");
    for (const name of ["Forgemarks of Runes", "Scroll of Wisdom", "Nothing"]) expect(ninjaUrl(name)).toBeUndefined();
  });
  it("aren't asked for again within the hour, unless the user says so", async () => {
    answer();
    const { refreshPrices } = await import("./prices");
    await refreshPrices(inLeague("Runes"));
    vi.setSystemTime(Date.now() + 59 * 60_000);
    await refreshPrices(inLeague("Runes"));
    expect(asked("price_overview")).toBe(LISTS.length);
    await refreshPrices(inLeague("Runes"), true);
    expect(asked("price_overview")).toBe(2 * LISTS.length);
    vi.setSystemTime(Date.now() + 61 * 60_000);
    await Promise.all([refreshPrices(inLeague("Runes")), refreshPrices(inLeague("Runes"))]);
    expect(asked("price_overview")).toBe(3 * LISTS.length);
  });
  it("made by an older version, with less in them, are asked for again", async () => {
    answer();
    kept.set("garimpo.prices", JSON.stringify({ ...snapshot("Runes"), categories: 12 }));
    const { refreshPrices } = await import("./prices");
    await refreshPrices(inLeague("Runes"));
    expect(asked("price_overview")).toBe(LISTS.length);
  });
  it("aren't asked for at all when the user turned them off", async () => {
    const { refreshPrices } = await import("./prices");
    await refreshPrices(inLeague("Runes", false), true);
    await refreshPrices(undefined);
    expect(invoke).not.toHaveBeenCalled();
  });
  it("stay as they are when some of the new ones can't be had", async () => {
    answer({ fails: ["Runes", "Abyss"] });
    const before = snapshot("Runes", 5);
    kept.set("garimpo.prices", JSON.stringify(before));
    const { prices, refreshPrices } = await import("./prices");
    await refreshPrices(inLeague("Runes"), true);
    expect(prices.snapshot).toEqual(before);
    expect(prices.error).toBe("Incomplete prices for Runes: Abyss, Runes");
  });
  it("of another league are never shown for this one", async () => {
    answer({ fails: ["Runes"] });
    kept.set("garimpo.prices", JSON.stringify(snapshot("Standard")));
    const { priceLabel, prices, refreshPrices } = await import("./prices");
    expect(priceLabel("Thing", ["exalted"])).toBe("3 ex");
    await refreshPrices(inLeague("Runes"));
    expect([prices.snapshot, priceLabel("Thing", ["exalted"]), kept.size]).toEqual([null, "", 0]);
  });
  it.each([false, true])("the league changed meanwhile: what comes for the one before is dropped (it fails: %s)", async (fails) => {
    answer();
    const normally = invoke.getMockImplementation()!;
    let arrive = () => {};
    const gate = new Promise<void>((resolve) => { arrive = resolve; });
    invoke.mockImplementation(async (command: string, about: { league: string }) => {
      if (about?.league === "Standard") {
        await gate;
        if (fails) throw new Error("late");
      }
      return normally(command, about);
    });
    const { prices, refreshPrices } = await import("./prices");
    const before = refreshPrices(inLeague("Standard"));
    await refreshPrices(inLeague("Runes"));
    arrive();
    await before;
    expect([prices.snapshot?.league, prices.error, JSON.parse(kept.get("garimpo.prices")!).league]).toEqual(["Runes", "", "Runes"]);
  });
  it("another window got are shown here too, and spare the request", async () => {
    answer();
    const { prices, refreshPrices } = await import("./prices");
    kept.set("garimpo.prices", JSON.stringify(snapshot("Runes")));
    for (const listener of listeners) listener({ key: "other" });
    expect(prices.snapshot).toBeNull();
    for (const listener of listeners) listener({ key: "garimpo.prices" });
    expect(prices.snapshot?.league).toBe("Runes");
    prices.snapshot = null;
    await refreshPrices(inLeague("Runes"));
    expect(asked("price_overview")).toBe(0);
  });
  it("damaged ones are none", async () => {
    kept.set("garimpo.prices", "{");
    expect((await import("./prices")).prices.snapshot).toBeNull();
  });
});

it("in words: a few digits, in the units chosen that have a rate", async () => {
  const { formatPrice, priceLabel, prices, valueLabel } = await import("./prices");
  expect([0.0123, 0.5, 1, 1.5, 3.256, 10, 21.54, 99.94, 720.6].map(formatPrice)).toEqual(["0.012", "0.5", "1", "1.5", "3.26", "10", "21.5", "99.9", "721"]);
  expect(priceLabel("Thing", ["exalted"])).toBe("");
  prices.snapshot = snapshot("Runes");
  expect(priceLabel("Thing", ["divine", "chaos", "exalted"])).toBe("3 ex · 0.012 div");
  expect(priceLabel("Thing", ["exalted"], 20)).toBe("60 ex");
  expect(valueLabel(1000, ["chaos", "divine"])).toBe("2 div");
  for (const wrong of [0, -1, NaN, Infinity]) {
    prices.snapshot = { ...snapshot("Runes"), values: { Thing: wrong } };
    expect([priceLabel("Thing", ["exalted"]), valueLabel(wrong, ["exalted"])]).toEqual(["", ""]);
    prices.snapshot = { ...snapshot("Runes"), units: { exalted: wrong } };
    expect([priceLabel("Thing", ["exalted"]), valueLabel(5, ["exalted"])]).toEqual(["", ""]);
  }
});

describe("the league to search in", () => {
  async function follow(setting: string | undefined) {
    const { followLeague } = await import("./league");
    const chosen = ref(setting), recovered = vi.fn();
    return { chosen, recovered, ...followLeague(() => chosen.value, recovered) };
  }
  const offline = new Error("offline");

  it("is the softcore one of the moment, never one of the Early Access", async () => {
    answer();
    const { currentLeague, loadLeagues, resolveLeague } = await import("./prices");
    expect((await loadLeagues()).map(({ name }) => name)).toEqual(["Hardcore Runes", "Standard", "Runes"]);
    expect(await resolveLeague("")).toBe("Runes");
    expect(asked("price_leagues")).toBe(1);
    expect(currentLeague(LEAGUES.slice(0, 2).map((league) => ({ ...league, displayName: "" })))).toBe("Standard");
    expect(currentLeague([])).toBe("");
  });
  it("where there is none, it says so, and the one the user chose needs no answer", async () => {
    answer({ leagues: [LEAGUES[0]] });
    const { resolveLeague } = await import("./prices");
    await expect(resolveLeague("")).rejects.toThrow("no current league");
    expect(await resolveLeague("Standard")).toBe("Standard");
    expect(asked("price_leagues")).toBe(1);
  });
  it("is asked for less and less often while nobody answers, and is known as soon as someone does", async () => {
    answer({ leagues: offline });
    const { league, check, recovered } = await follow("");
    for (let change = 0; change < 10; change++) check();
    await vi.advanceTimersByTimeAsync(0);
    expect([league.value, asked("price_leagues")]).toEqual(["", 1]);
    let times = 1;
    for (const seconds of [15, 30, 60, 120, 300, 300]) {
      await vi.advanceTimersByTimeAsync(seconds * 1000 - 1);
      expect(asked("price_leagues")).toBe(times);
      await vi.advanceTimersByTimeAsync(1);
      expect(asked("price_leagues")).toBe(++times);
    }
    expect(recovered).not.toHaveBeenCalled();
    answer();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(league.value).toBe("Runes");
    await vi.advanceTimersByTimeAsync(10 * 3_600_000);
    expect([recovered.mock.calls.length, asked("price_leagues")]).toEqual([1, times + 1]);
  });
  it("a search waits for the answer that is coming, and asks again only after a while", async () => {
    answer({ leagues: offline });
    const { check, resolve } = await follow("");
    check();
    expect([await resolve(), await resolve(), asked("price_leagues")]).toEqual(["", "", 1]);
    answer();
    await vi.advanceTimersByTimeAsync(10_000);
    expect([await resolve(), asked("price_leagues")]).toEqual(["Runes", 2]);
  });
  it("the user's own is used without asking, and forgotten when they go back to the current one", async () => {
    answer({ leagues: offline });
    const { league, check, resolve, chosen, stop } = await follow("Standard");
    check();
    expect([await resolve(), asked("price_leagues")]).toEqual(["Standard", 0]);
    chosen.value = "";
    expect(league.value).toBe("");
    stop();
  });
  it("nothing is asked before the options are read", async () => {
    const { check, resolve } = await follow(undefined);
    check();
    expect([await resolve(), invoke.mock.calls.length]).toEqual(["", 0]);
  });
});
