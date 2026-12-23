import { describe, expect, it, vi } from "vitest";
import { rateOf } from "./rate";
import { refresh, wealthLeague, type Sources } from "./refresh";
import { HOUR, QUOTE, slotsOf, withTabs } from "./samples";
import { history } from "./worth";

// The prices listen to the other windows as soon as they are imported.
vi.hoisted(() => vi.stubGlobal("window", { addEventListener() {} }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const sources = (divines: string, at: number, other: Partial<Sources> = {}) => ({
  screen: vi.fn(async () => ({ width: 0, height: 0, data: new Uint8Array() })),
  read: vi.fn(() => slotsOf({ "Divine Orb": divines })),
  prices: vi.fn(async () => QUOTE),
  played: async () => [{ at, seconds: at / 1000 }],
  now: () => at,
  ...other,
});
const fails = (message: string) => vi.fn(async () => { throw new Error(message); });

describe("a press on Refresh", () => {
  it("reads the screen once and makes one point", async () => {
    const first = sources("2", HOUR);
    let archive = await refresh(withTabs("one"), "Standard", "one", first);
    for (const source of [first.screen, first.read, first.prices]) expect(source).toHaveBeenCalledOnce();
    archive = await refresh(archive, "standard", "one", sources("8", 3 * HOUR));
    expect(history(archive, "Standard").map(({ at, divines }) => [at, divines])).toEqual([[HOUR, 2], [3 * HOUR, 8]]);
    expect(rateOf(archive, "Standard", "")).toMatchObject({ perHour: 3 });
  });
  it("another tab keeps what it had", async () => {
    const one = await refresh(withTabs("one", "two"), "Standard", "one", sources("2", HOUR));
    expect(history(await refresh(one, "Standard", "two", sources("5", 2 * HOUR)), "Standard").map(({ divines }) => divines)).toEqual([2, 7]);
  });
  it("saves nothing, and doesn't try again, when the screen or the prices can't be had", async () => {
    const screen = sources("1", 1, { screen: fails("The game is minimized.") });
    await expect(refresh(withTabs("one"), "Standard", "one", screen)).rejects.toThrow("minimized");
    expect(screen.screen).toHaveBeenCalledOnce();
    const unread = sources("1", 1, { read: () => { throw new Error("layout"); }, prices: fails("offline") });
    await expect(refresh(withTabs("one"), "Standard", "one", unread)).rejects.toThrow("layout");
    for (const prices of [fails("offline"), async () => null, async () => ({ ...QUOTE, league: "Hardcore" }), async () => ({ ...QUOTE, units: { exalted: 2 } })])
      await expect(refresh(withTabs("one"), "Standard", "one", sources("1", 1, { prices }))).rejects.toThrow("No prices for Standard yet. Nothing was saved.");
  });
  it("without the tab it is for, not even the screen is read", async () => {
    const from = sources("1", 1);
    await expect(refresh(withTabs("one"), "Standard", "two", from)).rejects.toThrow("Choose the tab");
    await expect(refresh(withTabs("one"), "Hardcore", "one", from)).rejects.toThrow("Choose the tab");
    expect(from.screen).not.toHaveBeenCalled();
    expect(from.prices).not.toHaveBeenCalled();
  });
  it("without the game's log the total is saved, and only the rate can't be told", async () => {
    const archive = await refresh(withTabs("one"), "Standard", "one", sources("1", 1, { played: fails("no log") }));
    expect(archive.points[0]).toMatchObject({ played: null });
    expect(rateOf(archive, "Standard", "Ask.")).toEqual({ reason: "Ask." });
  });
});

it("the league is the user's, or the current one, as soon as that is known", () => {
  const leagues = [["Hardcore Now", true, true], ["Now", false, true], ["Standard", false, false]].map(([name, hardcore, indexed]) => ({ name: `${name}`, displayName: `${name}`, hardcore: !!hardcore, indexed: !!indexed }));
  expect(wealthLeague("Standard", leagues, "Before")).toBe("Standard");
  expect(wealthLeague("", leagues, "Before")).toBe("Now");
  expect(wealthLeague("", [], "Before")).toBe("Before");
  expect(wealthLeague("", [])).toBe("");
  expect(wealthLeague(undefined, leagues, "Before")).toBe("");
});
