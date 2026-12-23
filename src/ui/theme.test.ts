import { describe, expect, it, vi } from "vitest";
// @ts-expect-error Node-only: the test reads the stylesheet from disk
import { readFileSync } from "node:fs";
import { applyStartupTheme, applyTheme, normalizeTheme, THEME_CACHE_KEY } from "./theme";
import { applyChanges } from "../options/settings";
// From disk: Vite gives CSS imported with ?raw as an empty string in tests.
const themeCss: string = readFileSync(new URL("./theme.css", import.meta.url), "utf8");
describe("theme persistence", () => {
 it("switches repeatedly and restores the exact Original attribute state", () => {
  const dataset: Record<string, string> = {};
  vi.stubGlobal("document", { documentElement: { dataset } });
  try {
   applyTheme("garimpo");
   expect(dataset.theme).toBe("garimpo");
   applyTheme("minimal");
   expect(dataset).toEqual({});
   applyTheme("garimpo");
   applyTheme("future");
   expect(dataset).toEqual({ theme: "garimpo" });
  } finally { vi.unstubAllGlobals(); }
 });
 it("paints a new window with the last saved theme before the settings load", () => {
  const dataset: Record<string, string> = {};
  const stored = new Map<string, string>();
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
  try {
   applyStartupTheme(); // Nothing remembered yet: the main theme, like the settings default.
   expect(dataset.theme).toBe("garimpo");
   applyTheme("minimal"); // Settings loaded in one window…
   expect(stored.get(THEME_CACHE_KEY)).toBe("minimal");
   dataset.theme = "garimpo"; // …a window opened later starts on Minimal, not Garimpo.
   applyStartupTheme();
   expect(dataset).toEqual({});
   stored.set(THEME_CACHE_KEY, "future");
   applyStartupTheme();
   expect(dataset.theme).toBe("garimpo");
  } finally { vi.unstubAllGlobals(); }
 });
 it("still applies the theme when local storage is unavailable", () => {
  const dataset: Record<string, string> = {};
  vi.stubGlobal("document", { documentElement: { dataset } });
  vi.stubGlobal("localStorage", { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); } });
  try {
   applyStartupTheme();
   expect(dataset.theme).toBe("garimpo");
   applyTheme("minimal");
   expect(dataset).toEqual({});
  } finally { vi.unstubAllGlobals(); }
 });
 it("keeps the overlay and price labels windows transparent in Garimpo", () => {
  const css = themeCss;
  for (const rule of css.match(/^:root\[data-theme="garimpo"\][^{\s]*\s*\{[^}]*\}/gm) ?? []) {
   if (/background/.test(rule)) expect(rule).toMatch(/:not\(\.overlay\):not\(\.labels\)/);
  }
 });
 it("leaves Minimal untouched: every rule waits for the Garimpo attribute", () => {
  const css = themeCss.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "");
  const selectors = (css.match(/[^{}]+(?=\{)/g) ?? []).flatMap((list: string) => {
   const out = [""];
   let depth = 0;
   for (const c of list) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (c === "," && depth === 0) out.push(""); else out[out.length - 1] += c;
   }
   return out.map((s) => s.trim()).filter(Boolean);
  });
  expect(selectors.length).toBeGreaterThan(10);
  for (const selector of selectors) expect(selector).toMatch(/^:root\[data-theme="garimpo"\]/);
 });
 it("draws the background over the component's own colour, so the overlay's opacity setting still works", () => {
  const rule = /:is\(\.window, \.panel\)[^{]*\{([^}]*)\}/.exec(themeCss)?.[1] ?? "";
  expect(rule).toContain('background-image:url("../assets/river-contours.svg") !important');
  expect(rule).not.toMatch(/background-color|background:/);
 });
 it("keeps the text of the coloured buttons readable", () => {
  const css = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
  const luminance = (hex: string) => {
   const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
   return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const [file, rule] of [["../wealth/WealthPanel.vue", "button.refresh"], ["../shell/MainView.vue", ".update-banner button"]]) {
   const body = css(file).split(`\n${rule} {`)[1]?.split("}")[0] ?? "";
   const back = /background: (#[0-9a-f]{6})/.exec(body)?.[1] ?? "";
   const text = /[^-]color: (#[0-9a-f]{6})/.exec(body)?.[1] ?? "";
   expect((luminance(back) + 0.05) / (luminance(text) + 0.05)).toBeGreaterThanOrEqual(4.5);
  }
 });
 it("defaults missing and unknown values to Garimpo", () => {
  for (const value of [undefined, null, "", "future", "original", "obsidian"]) expect(normalizeTheme(value)).toBe("garimpo");
 });
 it("keeps an explicit Minimal choice and migration marker while preserving custom styles", () => {
  const before = { theme: "minimal", themeMigrated: true, noteDetails: [{ color: "#123456" }], textColors: { currentMods: "#abcdef" } };
  const saved = JSON.parse(JSON.stringify(applyChanges(before, { theme: "garimpo" })));
  expect(normalizeTheme(saved.theme)).toBe("garimpo");
  expect(saved.themeMigrated).toBe(true);
  expect(saved.noteDetails).toEqual(before.noteDetails);
  expect(saved.textColors).toEqual(before.textColors);
  expect(normalizeTheme(applyChanges(saved, { theme: "minimal" }).theme)).toBe("minimal");
 });
});
