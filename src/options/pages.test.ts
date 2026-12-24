// @vitest-environment view
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, type Component } from "vue";
import { language } from "../i18n/i18n";
import { STARTING_SETTINGS } from "../testing/starting-settings";
import { click, createViewApp, enter, ViewNode } from "../testing/view-nodes";
import BackupSettings from "./BackupSettings.vue";
import { applyChanges, joinChanges, type Changes } from "./changes";
import ChatCommandSettings from "./ChatCommandSettings.vue";
import CurrencySettings from "./CurrencySettings.vue";
import ExperimentalSettings from "./ExperimentalSettings.vue";
import LeagueSetting from "./LeagueSetting.vue";
import MapCheckSettings from "./MapCheckSettings.vue";
import OverlaySettings from "./OverlaySettings.vue";
import PriceSettings from "./PriceSettings.vue";
import ProfileSettings from "./ProfileSettings.vue";
import type { Settings } from "./settings";
import TradeLoginSettings from "./TradeLoginSettings.vue";
import TradeSettings from "./TradeSettings.vue";

const { invoke, events, openUrl, prices, refreshPrices } = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return {
    invoke: vi.fn(), openUrl: vi.fn(), refreshPrices: vi.fn(async () => {}),
    events: {} as Record<string, (event: { payload: unknown }) => void>,
    prices: { leagues: [{ name: "Vaal", displayName: "Vaal" }], snapshot: null as unknown, error: "" },
  };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ emit: vi.fn(), listen: async (name: string, hear: (event: { payload: unknown }) => void) => { events[name] = hear; return () => { delete events[name]; }; } }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));
vi.mock("../market/prices", async (original) => ({ ...(await original<object>()), prices, refreshPrices, loadLeagues: async () => {}, currentLeague: () => "Vaal" }));

/** As the program keeps them, and what it was sent. */
let kept: Settings;
let sent: Changes<Settings>[];
let refuses = false;
const others: Record<string, (args: Record<string, unknown>) => unknown> = {};
beforeEach(() => {
  language.value = "en";
  kept = structuredClone(STARTING_SETTINGS) as Settings;
  sent = [];
  refuses = false;
  invoke.mockImplementation(async (command: string, args: Record<string, unknown> = {}) => {
    if (command === "get_settings") return kept;
    if (command !== "save_settings") return others[command]?.(args);
    if (refuses) throw new Error("disk");
    const changes = Object.values(args)[0] as Changes<Settings>;
    sent.push(changes);
    return (kept = applyChanges(kept, changes));
  });
});
let close = () => {};
afterEach(() => {
  close();
  vi.useRealTimers();
  invoke.mockReset();
  for (const name of Object.keys(others)) delete others[name];
});

const settle = async () => { for (let turn = 0; turn < 12; turn++) await nextTick(); };
async function open(page: Component, props = {}) {
  const root = new ViewNode("root");
  const app = createViewApp(page, props);
  app.mount(root);
  close = () => app.unmount();
  await settle();
  return root;
}
const the = (root: ViewNode, tag: string, name: string) => root.all(tag, name)[0]!;
const choice = (root: ViewNode, text: string) => root.all("label").find((label) => label.text.includes(text))!.all("input")[0]!;
const tick = async (node: ViewNode) => { (node.props.onChange as (event: object) => void)({ target: { checked: !node.props.checked } }); await settle(); };
const press = async (node: ViewNode) => { await click(node); await settle(); };
const fill = async (node: ViewNode, value: string) => { await enter(node, value); await settle(); };
const drag = async (node: ViewNode, value: string) => { (node.props.onInput as (event: object) => void)({ target: { value } }); await nextTick(); };

describe("the settings of a page", () => {
  it("shows at once what is dragged, and saves it now and then", async () => {
    const root = await open(OverlaySettings);
    vi.useFakeTimers();
    const slide = the(root, "input", "scale");
    for (const value of ["110", "120", "130"]) await drag(slide, value);
    expect(slide.props.value).toBe(130);
    expect(sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(60);
    expect(sent).toEqual([{ overlay: { scale: 1.3 } }]);
  });
  it("keeps what is being dragged when another page saves", async () => {
    const root = await open(OverlaySettings);
    vi.useFakeTimers();
    await drag(the(root, "input", "scale"), "150");
    events["settings-changed"]!({ payload: applyChanges(kept, { overlay: { opacity: 0.5 } }) });
    await nextTick();
    expect([the(root, "input", "scale").props.value, the(root, "input", "opacity").props.value]).toEqual([150, 50]);
  });
  it("saves what was dragged when the page is left", async () => {
    const root = await open(OverlaySettings);
    await drag(the(root, "input", "scale"), "90");
    close();
    close = () => {};
    await settle();
    expect(sent).toEqual([{ overlay: { scale: 0.9 } }]);
  });
  it("goes back to what is kept, and says so, when it can't be saved", async () => {
    const root = await open(ProfileSettings);
    refuses = true;
    await press(the(root, "button", "new"));
    expect(root.text).toContain("Settings could not be saved");
    expect(root.all("option")).toHaveLength(1);
    refuses = false;
    await press(the(root, "button", "new"));
    expect(root.text).not.toContain("Settings could not be saved");
    expect(root.all("option")).toHaveLength(2);
  });
  it("puts two changes in one, with what they take out", () => {
    const first = { trade: { account: "A" }, theme: null } as unknown as Changes<Settings>;
    const both = joinChanges(first, { trade: { listings: 10, account: null } } as unknown as Changes<Settings>);
    expect(both).toEqual({ trade: { account: null, listings: 10 }, theme: null });
  });
});

describe("the price check's page", () => {
  it("goes back from the exact value to the share there was", async () => {
    kept.trade.minPercent = 75;
    const root = await open(TradeSettings);
    await tick(choice(root, "exact value"));
    expect(kept.trade.minPercent).toBe(100);
    expect(root.all("input", "share")).toHaveLength(0);
    expect(root.text).toContain("searched from 100");
    await tick(choice(root, "Close to it"));
    expect(kept.trade.minPercent).toBe(75);
  });
  it("saves the share when it is let go", async () => {
    const root = await open(TradeSettings);
    const share = the(root, "input", "share");
    await drag(share, "60");
    expect(root.text).toContain("60% of it");
    expect(sent).toEqual([]);
    await fill(share, "60");
    expect(sent).toEqual([{ trade: { minPercent: 60 } }]);
  });
  it("keeps the tiers in order, and their number within what there is", async () => {
    const root = await open(TradeSettings);
    await fill(the(root, "select", "best-tier"), "5");
    expect(kept.trade).toMatchObject({ tickTierMin: 2, tickTier: 5 });
    await fill(the(root, "input", "best"), "99");
    expect(kept.trade.bestTiers).toBe(20);
    await fill(the(root, "input", "best"), "");
    expect(kept.trade.bestTiers).toBe(0);
  });
  it("saves each choice alone", async () => {
    const root = await open(TradeSettings);
    for (const text of ["Only the same base", "None of them", "searched by its name only", "own rarity"]) await tick(choice(root, text));
    await fill(the(root, "select", "sale"), "any");
    await fill(the(root, "select", "listings"), "10");
    expect(sent.map(({ trade }) => trade)).toEqual([{ sameBase: true }, { startTicks: "none" }, { uniqueTicks: "none" }, { rarityFilter: "item" }, { saleType: "any" }, { listings: 10 }]);
  });
});

describe("the login", () => {
  const LOGIN = "0123456789abcdef0123456789abcdef";
  const secrets = (root: ViewNode) => root.all("input").filter((input) => input.props["aria-label"] === "POESESSID");
  const button = (root: ViewNode, text: string, place = 0) => root.all("button").filter((one) => one.text === text)[place]!;

  it("never shows again what was saved, account or login", async () => {
    others.trade_login_status = () => false;
    others.trade_login_set = ({ id }) => { expect(id).toBe(LOGIN); };
    const root = await open(TradeLoginSettings);
    await drag(root.all("input", "write")[0]!, " Name#1234 ");
    await press(button(root, "Save"));
    expect(kept.trade.account).toBe("Name#1234");
    expect(secrets(root)[0]!.props.type).toBe("password");
    await drag(secrets(root)[0]!, LOGIN);
    await press(button(root, "Save"));
    expect(root.all("input").map((input) => input.props.value)).toEqual(["••••••", "••••••"]);
    expect(root.all("button", "log-in")).toHaveLength(0);
    expect(JSON.stringify(sent)).not.toContain(LOGIN);
    await press(button(root, "Change", 1));
    expect(secrets(root)[0]!.props.value).toBe("");
  });
  it("keeps what was written when it isn't taken, and says why", async () => {
    others.trade_login_set = () => { throw "This is not a POESESSID."; };
    const root = await open(TradeLoginSettings);
    await drag(secrets(root)[0]!, "short");
    await press(button(root, "Save", 1));
    expect(the(root, "p", "error").text).toBe("This is not a POESESSID.");
    expect(secrets(root)[0]!.props.value).toBe("short");
  });
  it("asks who logged in at the old address to do it again", async () => {
    others.trade_login_status = (about) => !(about as { hunter?: boolean }).hunter;
    const root = await open(TradeLoginSettings);
    expect(the(root, "p", "error").text).toContain("moved to pathofexile2.com");
    expect(root.all("button", "log-in")).toHaveLength(1);
    events["trade-login-done"]!({ payload: { error: null } });
    await settle();
    expect(root.all("button", "log-in")).toHaveLength(0);
  });
  it("hears from the site's own window, and forgets the login", async () => {
    others.trade_login_clear = () => {};
    const root = await open(TradeLoginSettings);
    await press(the(root, "button", "log-in"));
    expect(root.text).toContain("Log in on the window that opened");
    events["trade-login-done"]!({ payload: { error: "No login came." } });
    await settle();
    expect(the(root, "p", "error").text).toBe("No login came.");
    events["trade-login-done"]!({ payload: { error: null } });
    await settle();
    expect(root.text).toContain("Type your account name above");
    await press(the(root, "button", "take-out"));
    expect(root.text).toContain("Login removed from this PC.");
    expect(root.all("button", "log-in")).toHaveLength(1);
  });
});

describe("the overlay's page", () => {
  it("hides a part of the item, and brings it back", async () => {
    const root = await open(OverlaySettings);
    const section = root.all("fieldset").find((one) => one.text.includes("Shown in the overlay"))!.all("input")[0]!;
    const shown = section.props.checked;
    await tick(section);
    expect(kept.overlay.hiddenSections.length).toBe(shown ? 1 : 0);
    await tick(section);
    expect(kept.overlay.hiddenSections.length).toBe(shown ? 0 : 1);
  });
  it("brings the colours back", async () => {
    kept.textColors = { ...kept.textColors, canRoll: "#123456" };
    const root = await open(OverlaySettings);
    await press(the(root, "button", "usual"));
    expect(kept.textColors).toEqual(STARTING_SETTINGS.textColors);
  });
});

describe("maps and builds", () => {
  it("marks a modifier, changes the mark and takes it off", async () => {
    const root = await open(MapCheckSettings);
    const press1 = (mark: string) => press(root.all("li")[0]!.all("button", mark)[0]!);
    await press1("brick");
    expect(kept.mapCheck.profiles[0]!.brick).toHaveLength(1);
    await press1("wanted");
    expect(kept.mapCheck.profiles[0]).toMatchObject({ brick: [], wanted: [expect.any(String)] });
    await press1("wanted");
    expect(kept.mapCheck.profiles[0]!.wanted).toEqual([]);
  });
  it("searches in any order, and clears only once it is asked twice", async () => {
    kept.mapCheck.profiles[0]!.danger = ["x", "y"];
    const root = await open(MapCheckSettings);
    const all = root.all("li").length;
    await drag(the(root, "input", "search"), "fire monsters");
    await settle();
    const found = root.all("li").map((line) => line.text.toLowerCase());
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThan(all);
    expect(found.every((text) => text.includes("fire") && text.includes("monster"))).toBe(true);
    await drag(the(root, "input", "search"), "");
    await press(the(root, "button", "clear"));
    expect(kept.mapCheck.profiles[0]!.danger).toHaveLength(2);
    await press(the(root, "button", "danger"));
    expect(kept.mapCheck.profiles[0]!.danger).toEqual([]);
  });
  it("makes a build like another, renames it and deletes it", async () => {
    kept.mapCheck.profiles[0]!.danger = ["x"];
    const root = await open(ProfileSettings);
    expect(the(root, "button", "delete").props.disabled).toBe(true);
    await press(the(root, "button", "copy"));
    expect(kept.mapCheck).toMatchObject({ active: 1, profiles: [{ name: "Default" }, { name: "Profile 2", danger: ["x"] }] });
    await fill(the(root, "input", "rename"), "  Monk ");
    await fill(the(root, "input", "rename"), " ");
    expect(kept.mapCheck.profiles[1]!.name).toBe("Monk");
    await press(the(root, "button", "delete"));
    expect(root.text).toContain("Delete “Monk”, with its marks and rules?");
    await press(the(root, "button", "danger"));
    expect(kept.mapCheck).toMatchObject({ active: 0, profiles: [{ name: "Default", danger: ["x"] }] });
  });
});

describe("the backup", () => {
  it("leaves the user's own data out unless they say otherwise", async () => {
    const asked: unknown[] = [];
    others.export_settings = (args) => { asked.push(args); return true; };
    const root = await open(BackupSettings);
    await press(the(root, "button", "export"));
    await tick(choice(root, "Leave out personal data"));
    expect(root.text).toContain("POESESSID in plain text");
    await press(the(root, "button", "export"));
    await tick(choice(root, "Only the build profiles"));
    await press(the(root, "button", "export"));
    expect(asked).toEqual([{ profilesOnly: false, personal: false }, { profilesOnly: false, personal: true }, { profilesOnly: true, personal: false }]);
    expect(root.text).toContain("Build profiles exported.");
  });
  it("says what a file has before anything of it is used", async () => {
    const answers: unknown[] = [];
    others.import_pick = () => ({ kind: "all", version: "0.7.0", profiles: ["Monk"], login: false, account: true, saved: 3 });
    others.import_apply = ({ apply }) => { answers.push(apply); };
    const root = await open(BackupSettings);
    await press(the(root, "button", "import"));
    for (const text of ["Garimpo 0.7.0, with the profiles Monk", "in the file: 3", "an account name", "replace all your current settings"]) expect(root.text).toContain(text);
    await press(the(root, "button", "import")); // Another file: the first is let go.
    await press(the(root, "button", "leave"));
    await press(the(root, "button", "import"));
    await press(the(root, "button", "apply"));
    expect(answers).toEqual([false, false, true]);
    expect(root.text).toContain("Settings imported.");
  });
  it("tells what went wrong", async () => {
    others.import_pick = () => { throw "This is not a Garimpo file."; };
    const root = await open(BackupSettings);
    await press(the(root, "button", "import"));
    expect(the(root, "span", "error").text).toBe("This is not a Garimpo file.");
    expect(the(root, "button", "import").props.disabled).toBe(false);
  });
});

describe("the other pages", () => {
  it("has one default currency where the bar takes one", async () => {
    kept.currencyMulti = false;
    kept.defaultCurrencies = ["chaos", "exalted"];
    const root = await open(CurrencySettings);
    expect(kept.defaultCurrencies).toEqual(["exalted"]);
    const pressed = () => root.all("button", "currency").filter((button) => button.props["aria-pressed"]).length;
    await press(root.all("button", "currency").find((button) => !button.props["aria-pressed"])!);
    expect(pressed()).toBe(1);
    await tick(choice(root, "Several at once"));
    await press(root.all("button", "currency").find((button) => !button.props["aria-pressed"])!);
    expect(pressed()).toBe(2);
    await tick(choice(root, "One currency at a time"));
    expect(pressed()).toBe(1);
  });
  it("reads the screen on Alt only when it may read it at all", async () => {
    kept.screenRead = false;
    const root = await open(ExperimentalSettings);
    expect(choice(root, "on the ground").props.disabled).toBe(true);
    await tick(choice(root, "Read the screen"));
    expect(choice(root, "on the ground").props.disabled).toBe(false);
  });
  it("asks for the prices of the league chosen, and keeps one that has ended", async () => {
    kept.prices.league = "Dawn";
    const root = await open(LeagueSetting);
    expect(root.all("option").map((option) => option.text)).toEqual(["Current league: Vaal", "Vaal", "Dawn"]);
    refreshPrices.mockClear();
    await fill(root.all("select")[0]!, "");
    expect(refreshPrices).toHaveBeenCalledWith(expect.objectContaining({ league: "" }));
    expect(root.text).toContain("Follows the new league by itself");
  });
  it("shows the prices in the currencies ticked", async () => {
    kept.prices = { ...kept.prices, enabled: true, units: ["exalted"] };
    const root = await open(PriceSettings);
    await tick(root.all("input", "unit").find((unit) => !unit.props.checked)!);
    expect(kept.prices.units).toHaveLength(2);
    await press(the(root, "button", "now"));
    expect(refreshPrices).toHaveBeenLastCalledWith(kept.prices, true);
  });
  it("sends nothing to the chat until the user says so", async () => {
    const root = await open(ChatCommandSettings);
    expect([choice(root, "/hideout").props.checked, choice(root, "/played").props.checked]).toEqual([false, false]);
    await tick(choice(root, "/hideout"));
    expect(sent).toEqual([{ chatCommands: true }]);
  });
});
