// @vitest-environment view
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error Only the tests run on Node.
import { readFileSync } from "node:fs";
import { nextTick, reactive } from "vue";
import { language, t } from "../i18n/i18n";
import type { Settings } from "../options/settings";
import { click, createViewApp, enter, ViewNode } from "../testing/view-nodes";
import { ARCHIVE_KEY, loadArchive, saveArchive } from "./archive";
import { read, slotsOf, withTabs } from "./samples";
import WealthPanel from "./WealthPanel.vue";

const { invoke, prices, kept } = vi.hoisted(() => {
  const kept: Record<string, string> = {};
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept[key] ?? null, setItem: (key: string, value: string) => { kept[key] = value; }, removeItem: (key: string) => { delete kept[key]; } });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  return { invoke: vi.fn(), prices: { leagues: [], snapshot: null as unknown }, kept };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../market/prices", () => ({ prices, loadLeagues: async () => {}, refreshPrices: async () => {}, currentLeague: () => "" }));
vi.mock("./reader", () => ({ readCurrency: () => slotsOf({ "Divine Orb": "12", "Chaos Orb": "40" }) }));

let close = () => {};
const events: string[] = [];
function open(settings: Record<string, unknown> = {}) {
  const root = new ViewNode("root");
  const app = createViewApp(WealthPanel, {
    settings: reactive({ playedCommand: true, prices: { league: "Standard" }, ...settings }) as unknown as Settings,
    onPlayedSending: () => events.push("sending"), onPlayedFinished: () => events.push("finished"), onChatOptions: () => events.push("options"),
  });
  app.mount(root);
  close = () => app.unmount();
  return root;
}
const button = (root: ViewNode, name: string) => root.all("button", name)[0]!;
const settled = async () => { for (let turn = 0; turn < 8; turn++) await nextTick(); };
const called = () => invoke.mock.calls.map(([command]) => command);

beforeEach(() => {
  language.value = "en";
  prices.snapshot = { league: "Standard", fetchedAt: 7, values: { "Divine Orb": 400, "Chaos Orb": 20 }, units: { exalted: 2, divine: 400 } };
  invoke.mockImplementation(async (command: string) => (command === "wealth_capture" ? { width: 1, height: 1, data: [0, 0, 0, 0] } : command === "played_answers" ? [] : undefined));
});
afterEach(() => {
  close();
  invoke.mockReset();
  events.length = 0;
  for (const key of Object.keys(kept)) delete kept[key];
});

describe("the Wealth page", () => {
  it("asks for the tab's name first, and then reads it when the user says so", async () => {
    const root = open();
    expect(root.text).toContain("Name your Currency tab once.");
    expect(root.all("button", "refresh")).toEqual([]);
    await enter(root.all("input", "name")[0]!, "Main");
    await click(button(root, "add"));
    expect(root.text).toContain("Open the tab in the game, then click Refresh.");
    expect(called()).toEqual([]);

    await click(button(root, "refresh"));
    await settled();
    expect(called()).toEqual(["wealth_capture", "played_answers"]);
    expect(root.all("p", "total")[0]!.text).toContain("14");
    expect(loadArchive(localStorage).points).toHaveLength(1);
    expect(root.all("tbody")[0]!.all("td").map(({ text }) => text)).toEqual(["Divine Orb", "12", "200", "12", "Chaos Orb", "40", "10", "2"]);
    await click(root.all("button", "sort")[0]!);
    expect(root.all("tbody")[0]!.all("td")[0]!.text).toBe("Chaos Orb");
    // It is as it was the next time.
    close();
    expect(open().all("tbody")[0]!.all("td")[0]!.text).toBe("Chaos Orb");
  });
  it("says what went wrong, and lets the user press again", async () => {
    saveArchive(localStorage, withTabs("one"));
    const root = open();
    invoke.mockRejectedValueOnce("The game is minimized. Show it with the Currency tab open.");
    await click(button(root, "refresh"));
    await settled();
    expect(root.all("p", "error")[0]!.text).toContain("minimized");
    expect(button(root, "refresh").props.disabled).toBe(false);
    expect(loadArchive(localStorage).points).toEqual([]);
  });
  it("one press at a time", async () => {
    saveArchive(localStorage, withTabs("one"));
    const root = open();
    let answer = () => {};
    invoke.mockImplementationOnce(() => new Promise<void>((resolve) => { answer = resolve; }));
    await click(button(root, "ask-played"));
    await click(button(root, "ask-played"));
    await click(button(root, "refresh"));
    expect(called()).toEqual(["send_played"]);
    expect(events).toEqual(["sending"]);
    answer();
    await settled();
    expect(events).toEqual(["sending", "finished"]);
    expect(root.all("span", "received")[0]!.text).toBe("Played time received. Now Refresh.");
  });
  it("the window comes back too when the game doesn't answer, and tells it", async () => {
    saveArchive(localStorage, withTabs("one"));
    const root = open();
    invoke.mockRejectedValueOnce("/played was sent, but the game's log shows no answer.");
    await click(button(root, "ask-played"));
    await settled();
    expect(events).toEqual(["sending", "finished"]);
    expect(root.all("span", "error")[0]!.text).toContain("no answer");
  });
  it("without the option, the user is told to type it, and where the option is", async () => {
    saveArchive(localStorage, withTabs("one"));
    const root = open({ playedCommand: false });
    expect(root.all("button", "ask-played")).toEqual([]);
    await click(button(root, "link"));
    expect(events).toEqual(["options"]);
    expect(called()).toEqual([]);
  });
  it("two tabs: the one chosen is read, and one is removed only after a yes", async () => {
    saveArchive(localStorage, read(withTabs("one", "two"), "one", 1, { "Divine Orb": "3" }));
    const root = open();
    (root.all("input").filter(({ props }) => props.type === "radio")[1]!.props.onChange as () => void)();
    await nextTick();
    await click(button(root, "refresh"));
    await settled();
    expect(loadArchive(localStorage).points.map(({ tabId }) => tabId)).toEqual(["one", "two"]);
    expect(root.all("details")).toHaveLength(2);

    await click(button(root, "remove"));
    expect(root.all("div", "confirm")[0]!.text).toContain("Remove “one” and its history?");
    await click(button(root, "cancel"));
    expect(loadArchive(localStorage).tabs).toHaveLength(2);
    await click(button(root, "remove"));
    await click(button(root, "danger"));
    expect(loadArchive(localStorage).tabs.map(({ id }) => id)).toEqual(["two"]);
  });
  it("damaged data is never written over: only the user deletes it", async () => {
    kept[ARCHIVE_KEY] = "{broken";
    const root = open();
    expect(root.all("p", "error")[0]!.text).toContain("damaged");
    expect(root.all("fieldset")[0]!.props.disabled).toBe(true);
    await enter(root.all("input", "name")[0]!, "Main");
    await click(button(root, "add"));
    expect(kept[ARCHIVE_KEY]).toBe("{broken");
    await click(button(root, "delete-all"));
    await click(button(root, "danger"));
    expect(kept).toEqual({});
    expect(root.all("p", "error")).toEqual([]);
  });
  it("everything it says is in Portuguese too", () => {
    language.value = "pt";
    saveArchive(localStorage, read(withTabs("one"), "one", 1, { "Divine Orb": "3", "Vaal Orb": "?", "Regal Orb": "2" }));
    const { text } = open();
    expect(text).toContain(t("Wealth"));
    for (const english of ["not counted", "unreadable", "per hour", "First reading", "Refresh", "History", "Quantity", "Prices:", "Export", "Delete"]) expect(text).not.toMatch(new RegExp(`${english}(?![a-z])`));
  });
});

describe("the rules of the game", () => {
  const source = (path: string) => (readFileSync(path, "utf8") as string).split("#[cfg(test)]")[0]!;
  const times = (text: string, what: RegExp) => text.match(what)?.length ?? 0;
  it("one press reads the screen once: nothing reads it by itself, or sends anything to the game then", () => {
    const page = ["WealthPanel.vue", "ReadSteps.vue", "TabChooser.vue", "TabTable.vue", "WealthChart.vue", "WealthSummary.vue", "wealth.ts", "refresh.ts", "played.ts"].map((file) => source(`src/wealth/${file}`)).join("\n");
    expect(times(page, /"wealth_capture"/g)).toBe(1);
    expect(times(page, /"send_played"/g)).toBe(1);
    expect(times(page, /@click="readTab"/g)).toBe(1);
    expect(times(page, /@click="askPlayed"/g)).toBe(1);
    expect(page).not.toMatch(/setInterval|setTimeout|watch\(|watchEffect|requestAnimationFrame/);
    const capture = source("src-tauri/src/wealth.rs");
    expect(times(capture, /ocr::capture\(/g)).toBe(1);
    // No file is made of it, and our windows don't blink.
    expect(capture).not.toMatch(/\bloop\b|std::fs|SendInput|chat_command|clipboard|\.hide\(|\.show\(/);
    const sender = source("src-tauri/src/played.rs");
    expect(times(sender, /chat_command::send\(/g)).toBe(1);
    expect(sender).not.toMatch(/ocr::|wealth::/);
  });
});
