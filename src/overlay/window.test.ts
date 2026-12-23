// @vitest-environment view
import { beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";

const tauri = vi.hoisted(() => ({ invoke: vi.fn(), position: { x: 10, y: 20 }, setSize: vi.fn(async () => {}), setPosition: vi.fn(async () => {}) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: tauri.invoke }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({ outerPosition: async () => ({ ...tauri.position }), setSize: tauri.setSize, setPosition: tauri.setPosition, startResizeDragging: vi.fn() }),
  LogicalSize: class { constructor(public width: number, public height: number) {} },
  PhysicalPosition: class { constructor(public x: number, public y: number) {} },
}));
// Its events are those of a page.
const heard: Record<string, (event?: unknown) => unknown> = {};
const mounted: (() => void)[] = [];
const unmounted: (() => void)[] = [];
vi.mock("vue", async (original) => ({ ...(await original<typeof import("vue")>()), onMounted: (run: () => void) => mounted.push(run), onUnmounted: (run: () => void) => unmounted.push(run) }));
const page = {
  innerWidth: 520, innerHeight: 300, devicePixelRatio: 2, screen: { availWidth: 1920 },
  addEventListener: (name: string, run: () => void) => { heard[name] = run; }, removeEventListener: (name: string) => { delete heard[name]; },
  setTimeout: (run: () => void, wait: number) => setTimeout(run, wait), clearTimeout: (timer: number) => clearTimeout(timer),
};
vi.stubGlobal("window", page);
vi.stubGlobal("requestAnimationFrame", (run: () => void) => { run(); return 1; });
vi.stubGlobal("cancelAnimationFrame", () => {});
const { useOverlayWindow } = await import("./window");

const sent = (command: string) => tauri.invoke.mock.calls.filter(([name]) => name === command).map(([, args]) => args);
let tall = 400;
const box = { style: { height: "" }, get scrollHeight() { return tall; }, offsetHeight: 2, clientHeight: 0, setPointerCapture() {}, releasePointerCapture() {} };
function make({ how = "tall" as "one" | "tall" | "two", extra = 0, scale = 1 } = {}) {
  const saved: number[] = [];
  const more = ref(extra);
  const overlay = effectScope().run(() => useOverlayWindow({
    panel: ref(box as unknown as HTMLElement), extra: () => more.value, columns: () => how, scale: () => saved[saved.length - 1] ?? scale,
    saveScale: async (value) => saved.push(value), session: () => 7,
  }))!;
  mounted.splice(0).forEach((run) => run());
  return { overlay, saved, more };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  tall = 400;
  page.innerWidth = 520;
  tauri.position = { x: 10, y: 20 };
  tauri.setPosition.mockClear();
  tauri.invoke.mockReset();
  tauri.invoke.mockImplementation(async (command: string) => (command === "overlay_max_height" ? 1000 : undefined));
});

describe("the overlay's window", () => {
  it("is as large as what it shows, at the user's scale", async () => {
    const { overlay } = make({ scale: 1.5, extra: 90 });
    await overlay.open();
    expect(sent("show_overlay")).toEqual([{ contentWidth: 610 * 1.5, contentHeight: 403, ocrSession: 7 }]);
    expect(overlay.visible.value).toBe(true);
  });
  it("has two columns when one is higher than the game, and never more than the game's height", async () => {
    tall = 1200;
    const { overlay } = make();
    await overlay.open();
    expect(sent("show_overlay")[0]).toMatchObject({ contentWidth: 1040, contentHeight: 1000 });
    // Changed, it stays as wide: what was clicked stays under the mouse. Opened anew, it doesn't.
    tall = 400;
    await overlay.refit();
    expect(sent("show_overlay")[1]).toMatchObject({ contentWidth: 1040, contentHeight: 403 });
    await overlay.open();
    expect(sent("show_overlay")[2]).toMatchObject({ contentWidth: 520 });
    tall = 1200;
    const one = make({ how: "one" }).overlay;
    await one.open();
    expect(one.columns.value).toBe(1);
  });
  it("has two at once for the wide pages, where the screen is wide enough", async () => {
    const { overlay } = make({ how: "two" });
    await overlay.open();
    expect(overlay.columns.value).toBe(2);
    const large = make({ how: "two", scale: 1.6 }).overlay;
    await large.open();
    expect(large.columns.value).toBe(1);
  });
  it("isn't shown by what comes after it closed, or was taken off the page", async () => {
    const { overlay } = make();
    const opening = overlay.open();
    await overlay.close();
    await opening;
    expect(sent("show_overlay")).toEqual([]);
    unmounted.splice(0).forEach((run) => run());
    await overlay.open();
    expect([sent("show_overlay"), Object.keys(heard)]).toEqual([[], []]);
  });
});

describe("a pinned window", () => {
  it("stays where it is; only its height follows, until it closes", async () => {
    const { overlay, more } = make();
    await overlay.open();
    await overlay.togglePin();
    await overlay.refit();
    expect(sent("fit_overlay_height")).toEqual([{ contentHeight: 403 }]);
    more.value = 90;
    await overlay.widen();
    expect(tauri.setSize.mock.calls[0]).toEqual([{ width: 610, height: 300 }]);
    // The user's still, once unpinned.
    await overlay.togglePin();
    expect([overlay.pinned.value, overlay.taken.value]).toEqual([false, true]);
    overlay.closed();
    await overlay.open();
    expect(overlay.taken.value).toBe(false);
  });
});

describe("the user", () => {
  it("resizes the text with the window, and it is kept", async () => {
    const { overlay, saved } = make();
    await overlay.open();
    // The window's answer to being opened isn't the user.
    page.innerWidth = 780;
    heard.resize();
    expect(overlay.zoom.value).toBe(1);
    await vi.advanceTimersByTimeAsync(700);
    heard.resize();
    expect(overlay.zoom.value).toBe(1.5);
    tauri.position = { x: 0, y: 20 };
    await vi.advanceTimersByTimeAsync(400);
    expect(saved).toEqual([1.5]);
    // By its left edge: it was moved too.
    expect(sent("remember_overlay_position")).toHaveLength(1);
    expect(sent("show_overlay").slice(-1)[0]).toMatchObject({ contentWidth: 780 });
  });
  it("moves it by what isn't a control", async () => {
    const { overlay } = make();
    await overlay.open();
    const press = (control: boolean) => overlay.grab({ button: 0, pointerId: 1, screenX: 100, screenY: 100, target: { closest: () => (control ? {} : null) } } as never);
    await press(true);
    expect(overlay.moving.value).toBe(false);
    await press(false);
    overlay.move({ screenX: 110, screenY: 95 } as PointerEvent);
    expect(tauri.setPosition.mock.calls).toEqual([[{ x: 30, y: 10 }]]);
    overlay.drop({ pointerId: 1 } as PointerEvent);
    await vi.advanceTimersByTimeAsync(100);
    expect(sent("remember_overlay_position")).toHaveLength(1);
    // A click isn't a move.
    await press(false);
    overlay.drop({ pointerId: 1 } as PointerEvent);
    await vi.advanceTimersByTimeAsync(100);
    expect(sent("remember_overlay_position")).toHaveLength(1);
  });
  it("sees the whole of a high tooltip", async () => {
    const { overlay } = make();
    await overlay.open();
    await heard["tooltip-space"]({ detail: { height: 700 } });
    await heard["tooltip-space"]({ detail: { height: 5000 } });
    expect(sent("show_overlay").slice(1).map(({ contentHeight }) => contentHeight)).toEqual([700, 1000]);
  });
});
