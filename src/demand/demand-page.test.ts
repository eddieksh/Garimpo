// @vitest-environment view
import { afterAll, expect, it, vi } from "vitest";

const { opened, saved } = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  return { opened: [] as string[], saved: [] as unknown[] };
});
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: async (url: string) => void opened.push(url) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: async (_: string, about: { changes: unknown }) => (saved.push(about.changes), {}) }));

import { mounted, only, settled } from "../testing/mounted";
import { click } from "../testing/view-nodes";
import { STARTING_SETTINGS } from "../testing/starting-settings";
import DemandPanel from "./DemandPanel.vue";
import { demand } from "./service";

afterAll(() => { vi.unstubAllGlobals(); });

it("says when to come back, then what is wanted, and opens it on the site", async () => {
  const settings = { ...STARTING_SETTINGS, demandTracker: true };
  const { root, close } = await mounted(DemandPanel, { settings });
  expect(root.text).toContain("about an hour");
  demand.data = { league: "Standard", samples: [], outcomes: Array.from({ length: 20 }, (_, i) => ({ kind: "weapon.bow", at: Date.now(), price: 600, stats: i < 8 ? ["1202301673"] : [], hours: 6, gone: i < 10, ...(i === 9 && { item: { base: "Warmonger Bow", ilvl: 82, lines: [{ text: "+2 to Level of all Projectile Skills", tier: "S3" }] } }) })) };
  await settled();
  expect(root.all("tbody")[0]!.text).toMatch(/Bow.*39%.*10 of 20.*Level of all Projectile Skills.*80% against 0%/);
  // Of too few gone, how many they are and no percentage.
  const whole = demand.data;
  demand.data = { ...whole, outcomes: whole.outcomes.slice(4) };
  await settled();
  expect(root.all("tbody")[0]!.text).toMatch(/6 of 16 so far.*still few/);
  expect(root.all("span", "share")).toHaveLength(0);
  demand.data = whole;
  await settled();
  const [went, site] = root.all("button", "small");
  expect(root.text).not.toContain("Warmonger Bow");
  await click(went!);
  expect(only(root.all("ul", "examples")).text).toMatch(/Warmonger Bow.*ilvl 82.*gone in 6 h.*S3.*Projectile/);
  await click(site!);
  const { query } = JSON.parse(new URL(opened[0]!).searchParams.get("q")!);
  expect(query.stats[0].filters[0].id).toBe("explicit.stat_1202301673");
  expect(query.filters.trade_filters.filters.indexed).toBeUndefined();
  close();
});
