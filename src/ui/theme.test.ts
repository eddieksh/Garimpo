import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error there are no types of Node here
import { readFileSync } from "node:fs";

const app = vi.hoisted(() => ({ heard: (_: { payload: { theme: string } }) => {}, settings: async () => ({ theme: "garimpo" }) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async (_: string, heard: typeof app.heard) => { app.heard = heard; return () => {}; } }));
vi.mock("../options/settings", () => ({ getSettings: () => app.settings() }));
const { applyStartupTheme, applyTheme, followSettingsTheme, THEME_KEY, themeOf } = await import("./theme");

let dataset: Record<string, string>;
let store: Map<string, string>;
beforeEach(() => {
  dataset = {};
  store = new Map();
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

describe("the look of a window", () => {
  it("is Garimpo's unless Minimal is asked for", () => {
    expect([undefined, null, "", "obsidian", "minimal"].map(themeOf)).toEqual(["garimpo", "garimpo", "garimpo", "garimpo", "minimal"]);
  });
  it("is remembered for the next window", () => {
    applyTheme("minimal");
    dataset.theme = "garimpo";
    applyStartupTheme();
    expect([dataset, store.get(THEME_KEY)]).toEqual([{}, "minimal"]);
  });
  it("still applies without storage", () => {
    const refused = () => { throw new Error("denied"); };
    vi.stubGlobal("localStorage", { getItem: refused, setItem: refused });
    applyStartupTheme();
    expect(dataset).toEqual({ theme: "garimpo" });
    applyTheme("minimal");
    expect(dataset).toEqual({});
  });
  it("a change made while the settings load is the one kept", async () => {
    app.settings = async () => { app.heard({ payload: { theme: "minimal" } }); return { theme: "garimpo" }; };
    await followSettingsTheme();
    expect(dataset).toEqual({});
  });
});

describe("theme.css", () => {
  // Read from the disk: Vite gives tests an empty text for a style sheet.
  const css: string = readFileSync(new URL("./theme.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules = Array.from(css.matchAll(/([^{}]+)\{([^{}]*)\}/g), ([, selector, body]) => ({ selector: selector!.trim(), body: body! }));
  it("changes nothing in Minimal", () => {
    expect(rules.length).toBeGreaterThan(10);
    expect(rules.filter((r) => !r.selector.startsWith(':root[data-theme="garimpo"]')).map((r) => r.selector)).toEqual([]);
  });
  it("leaves the windows over the game transparent", () => {
    const page = rules.filter((r) => /background/.test(r.body) && /^:root\[data-theme="garimpo"\][^ ]*$/.test(r.selector));
    expect(page.map((r) => r.selector)).toEqual([':root[data-theme="garimpo"]:not(.overlay):not(.labels)']);
  });
  it("draws over a panel's colour, never in its place: the overlay's opacity is in it", () => {
    const panel = rules.find((r) => r.body.includes("river-contours") && /\.panel/.test(r.selector))!;
    expect(panel.body).not.toMatch(/background(?:-color)?:/);
  });
});
