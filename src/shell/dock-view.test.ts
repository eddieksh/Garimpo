// @vitest-environment view
import { beforeEach, expect, it, vi } from "vitest";
import { type Component } from "vue";
import { click, createViewApp, ViewNode } from "../testing/view-nodes";

const calls = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(), settings: { language: "en", hunter: { enabled: false }, dock: { enabled: true, folded: false, craft: false, top: 0.27 } } };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: calls.invoke }));
vi.mock("../craft/LiveCraft.vue", () => ({ default: { render: () => "the live profit" } }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn(async () => () => {}) }));

const { default: DockView } = await import("./DockView.vue");
// After the imports: Vue looks for a full document when it loads.
vi.stubGlobal("document", { documentElement: { classList: { add() {} } } });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const sent = (command: string) => calls.invoke.mock.calls.filter(([c]) => c === command).map(([, args]) => args);

async function open() {
  const root = new ViewNode("root");
  createViewApp(DockView as Component).mount(root);
  await flush();
  const bar = root.all("nav")[0];
  const on = (node: ViewNode, event: string, args: object = {}) => (node.props[event] as (e: object) => void)({ button: 0, currentTarget: {}, ...args });
  return { root, bar, on, brand: root.all("button", "brand")[0], places: () => root.all("button", "place") };
}
beforeEach(() => {
  Object.assign(calls.settings.dock, { folded: false, craft: false });
  calls.invoke.mockReset();
  calls.invoke.mockImplementation(async (command: string, args?: { changes?: { dock?: object } }) => {
    if (command === "save_settings") Object.assign(calls.settings.dock, args?.changes?.dock);
    return command === "get_settings" || command === "save_settings" ? structuredClone(calls.settings) : undefined;
  });
});

it("opens each view of the main window", async () => {
  const { places, brand } = await open();
  expect(places()).toHaveLength(10);
  await click(places()[2]);
  await click(brand);
  expect(sent("dock_open")).toEqual([{ view: "market" }, { view: null }]);
});

it("shows the names only once the mouse rests on it", async () => {
  const { bar, on } = await open();
  on(bar, "onPointerenter");
  on(bar, "onPointerleave");
  await wait(300);
  expect(bar.text).toBe("");
  on(bar, "onPointerenter");
  await wait(300);
  expect(bar.text).toContain("Craft profit");
  on(bar, "onPointerleave");
  await flush();
  expect(bar.text).toBe("");
});

it("folds down to the logo, and still opens under the mouse", async () => {
  const { root, bar, on, places } = await open();
  on(bar, "onPointerenter");
  await wait(300);
  await click(root.all("button", "fold")[0]);
  await flush();
  expect(calls.settings.dock.folded).toBe(true);
  expect(places()).toHaveLength(0);
  on(bar, "onPointerenter");
  await wait(300);
  expect(places()).toHaveLength(10);
});

it("a drag moves the bar and doesn't open the window; a shaky click still does", async () => {
  const { on, brand } = await open();
  on(brand, "onPointerdown", { screenY: 100 });
  on(brand, "onPointermove", { screenY: 140 });
  on(brand, "onPointerup");
  await click(brand);
  expect(sent("dock_drag").map((a) => a.phase)).toEqual(["start", "move", "end"]);
  expect(sent("dock_open")).toEqual([]);
  on(brand, "onPointerdown", { screenY: 100 });
  on(brand, "onPointermove", { screenY: 102 });
  on(brand, "onPointerup");
  await click(brand);
  expect(sent("dock_open")).toEqual([{ view: null }]);
});

it("becomes a panel with the live profit, which the mouse doesn't change", async () => {
  const { root, bar, on, places } = await open();
  expect(bar.text).not.toContain("the live profit");
  await click(root.all("button", "start")[0]);
  await flush();
  expect(calls.settings.dock.craft).toBe(true);
  expect(bar.text).toContain("the live profit");
  on(bar, "onPointerenter");
  await wait(300);
  expect(bar.text).not.toContain("Hunter");
  expect(places()).toHaveLength(10);
  await click(root.all("button", "stop")[0]);
  await flush();
  expect(bar.text).toBe("");
});
