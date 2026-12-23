// @vitest-environment view
import { afterAll, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { click, createViewApp, ViewNode } from "../testing/view-nodes";

const calls = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(), copied: [] as string[] };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: calls.invoke }));
vi.stubGlobal("navigator", { clipboard: { writeText: async (text: string) => { calls.copied.push(text); } } });
afterAll(() => { vi.unstubAllGlobals(); });

const { default: MapsPanel } = await import("./MapsPanel.vue");
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const two = (n: number) => String(n).padStart(2, "0");
const ago = (minutes: number) => {
  const d = new Date(Date.now() - minutes * 60_000);
  return `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};
const area = (minutes: number, id: string, seed: string) => ({ at: ago(minutes), kind: "area", area: id, level: 79, seed });
async function open(brick: string[]) {
  const root = new ViewNode("root");
  const app = createViewApp(MapsPanel as Component, { settings: { mapCheck: { enabled: true, active: 0, profiles: [{ name: "Mago", brick, danger: [], wanted: [] }] } } });
  const problems: string[] = [];
  app.config.warnHandler = (m) => problems.push(m);
  app.config.errorHandler = (e) => problems.push(String(e));
  app.mount(root);
  await flush();
  expect(problems).toEqual([]);
  return { root, close: () => app.unmount() };
}

it("shows the session of the log, and copies the search of the marked modifiers", async () => {
  calls.invoke.mockResolvedValue([area(30, "MapMesa", "1"), { at: ago(28), kind: "death", area: "", level: 0, seed: "" }, area(20, "HideoutFelled", "2"), area(10, "MapRustbowl", "3")]);
  const { root, close } = await open(["monsters are evasive"]);
  expect(root.all("strong").map((s) => s.text)).toEqual(["Rustbowl", "Mesa"]);
  expect(root.all("dd").map((d) => d.text).slice(0, 4)).toEqual(["1", "2.0", "10:00", "1"]);
  const text = root.all("code")[0].text;
  expect(text).toMatch(/^"!.+"$/);
  await click(root.all("button", "primary")[0]);
  await flush();
  expect(calls.copied).toEqual([text]);
  close();
});

it("without a log nor a mark, says what to do", async () => {
  calls.invoke.mockResolvedValue([]);
  const { root, close } = await open([]);
  expect(root.all("code")).toEqual([]);
  expect(root.text).toContain("No map yet");
  expect(root.text).toContain("No modifier marked");
  close();
});
