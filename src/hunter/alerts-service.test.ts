import { afterAll, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(async (_command: string, _args?: any): Promise<any> => undefined) };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: calls.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async () => () => {} }));
afterAll(() => { vi.unstubAllGlobals(); });

const { reactive, nextTick } = await import("vue");
const { startHunter } = await import("./service");
const { prices } = await import("../market/prices");
const { uniques } = await import("../market/uniques");
const flush = async () => { await nextTick(); await new Promise((r) => setTimeout(r, 5)); };
const league = (exalted: number, fetchedAt: number) => ({ league: "Standard", fetchedAt, items: [{ name: "Headhunter", base: "Heavy Belt", exalted, change: -4, days: [], listings: 40, page: "" }] });

it("tells a price alert once, with the hunter off, and saves that it was told", async () => {
  const state = reactive({ settings: { hunter: { enabled: false, watches: [] }, prices: { league: "Standard", enabled: false, units: [] }, followed: [{ name: "Headhunter", base: "Heavy Belt", exalted: 100, since: 1, alert: { exalted: 80, above: false, told: false } }] } as any });
  calls.invoke.mockImplementation(async (command, args) => {
    if (command === "save_settings") { const changes = args.changes ?? args.patch ?? Object.values(args)[0]; state.settings = { ...state.settings, ...changes }; return state.settings; }
    return undefined;
  });
  const now = Date.now();
  prices.snapshot = { league: "Standard", fetchedAt: now, units: { exalted: 1, divine: 50 }, values: {} } as any;
  uniques.snapshot = league(90, now) as any;
  const stop = startHunter(() => state.settings);
  const alerts = () => calls.invoke.mock.calls.filter(([c]) => c === "hunter_alert").map(([, a]) => a.offer);
  await flush();
  expect(alerts()).toEqual([]);
  uniques.snapshot = league(78, now + 1) as any;
  await flush();
  expect(alerts()).toHaveLength(1);
  expect(alerts()[0]).toMatchObject({ alert: true, token: "", title: "Headhunter", off: "-4.0%" });
  expect(state.settings.followed[0].alert.told).toBe(true);
  uniques.snapshot = league(70, now + 2) as any;
  await flush();
  expect(alerts()).toHaveLength(1);
  stop();
});
