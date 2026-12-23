// @vitest-environment view
// The saved crafts and the saved trades, each on its page. What is saved is only ever text, as in the file of the app.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import currency from "../item/fixtures/currency-divine.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem } from "../item/item";
import { CraftPage } from "../testing/craft-page";
import { mounted, only, settled } from "../testing/mounted";
import { click, enter, ViewNode } from "../testing/view-nodes";
import type { SavedEntry } from "./entry";

const app = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(), openUrl: vi.fn(), hearing: new Set<() => void>() };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: app.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async (_: string, hear: () => void) => { app.hearing.add(hear); return () => app.hearing.delete(hear); } }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: app.openUrl }));
import CraftingView from "../craft/CraftingView.vue";
import AdvancedTrading from "../trade/AdvancedTrading.vue";

beforeAll(() => { vi.stubGlobal("document", { activeElement: null }); });
afterAll(() => { vi.unstubAllGlobals(); });

let file: string;
let isFull: boolean;
const kept = (): SavedEntry[] => JSON.parse(file);
const keep = (entries: unknown[]) => { file = JSON.stringify(entries); };
const commands: Record<string, (args: any) => unknown> = {
  saved_list: ({ kind }) => ({ entries: kept().filter((entry) => entry.kind === kind).map((entry) => ({ ...entry, data: undefined })), unreadable: 0, source: "saved" }),
  saved_get: ({ id }) => kept().find((entry) => entry.id === id),
  saved_put({ entry }) {
    if (isFull) throw "disk full";
    keep([...kept().filter(({ id }) => id !== entry.id), entry]);
  },
  saved_rename: ({ id, name }) => keep(kept().map((entry) => (entry.id === id ? { ...entry, name } : entry))),
  saved_delete: ({ id }) => keep(kept().filter((entry) => entry.id !== id)),
  price_leagues: () => [{ name: "Standard", displayName: "Standard", hardcore: false, indexed: true }],
};
beforeEach(() => {
  keep([]);
  isFull = false;
  app.openUrl.mockReset();
  app.invoke.mockReset();
  app.invoke.mockImplementation(async (command: string, args: unknown) => commands[command]?.(args) ?? false);
});

class SavedPage {
  readonly craft: CraftPage;
  constructor(readonly root: ViewNode, readonly close: () => void) { this.craft = new CraftPage(root); }
  get rows() { return this.root.all("li", "entry"); }
  get names() { return this.rows.map((row) => row.all("strong")[0]!.text); }
  get question() { return this.root.all("div", "confirm")[0]?.text; }
  get name() { return only(this.root.all("input", "name")); }
  said(kind: "error" | "done") { return this.root.all("p", kind).map(({ text }) => text).join(); }
  async press(kind: string, within = this.root) { await click(within.all("button", kind)[0]!); await settled(); }
  async on(row: number, kind: string) { await this.press(kind, this.rows[row]!); }
  async save(as?: string) {
    if (as !== undefined) await enter(this.name, as);
    await this.press("primary", only(this.root.all("form", "save")));
  }
  /** One more step, with whatever comes first. */
  async chaos() {
    await this.craft.choose("Chaos Orb");
    await this.craft.mark(0);
    await this.craft.take();
  }
}
async function page(view: unknown, props: Record<string, unknown>) {
  const { root, close } = await mounted(view, props);
  if (!root.all("div", "body").length) await click(root.all("button", "saved-toggle")[0]!);
  return new SavedPage(root, close);
}
const crafts = (copy?: string) => page(CraftingView, { item: copy ? readItem(copy) : null, units: ["exalted"], showChances: true });
const trades = (copy?: string) => page(AdvancedTrading, { item: copy ? readItem(copy) : null, league: "Standard", back: "Close" });

describe("a craft", () => {
  it("comes back as it was, marks too, with no item copied", async () => {
    let saved = await crafts(rareGloves);
    await saved.chaos();
    await saved.chaos();
    await saved.craft.choose("Orb of Annulment");
    await saved.craft.mark(2);
    const { text } = saved.craft.side;
    const suggested = String(saved.name.props.value);
    expect(suggested).toMatch(/^Vortex Grip, Utility Wraps: Chaos Orb$/);
    await saved.save();
    expect([saved.names, saved.rows[0]!.text]).toEqual([[suggested], expect.stringContaining("2 steps")]);
    saved.close();

    saved = await crafts();
    // Nothing to save, and the list is open already.
    expect([saved.root.all("form", "save"), saved.craft.side, saved.names]).toEqual([[], undefined, [suggested]]);
    await saved.on(0, "open");
    expect(saved.craft.side.text.replace("Reset to the saved item", "Reset to the copied item")).toBe(text);
    await saved.craft.press("undo");
    await saved.craft.press("undo");
    expect([saved.craft.steps, saved.craft.changes]).toEqual([[], []]);
    saved.close();
  });

  it("asks before what isn't saved is lost", async () => {
    const saved = await crafts(rareGloves);
    await saved.chaos();
    await saved.save("One step");
    await saved.chaos();
    await saved.on(0, "open");
    expect(saved.question).toContain("isn't saved");
    await saved.press("cancel");
    expect([saved.question, saved.craft.steps.length]).toEqual([undefined, 2]);
    await saved.on(0, "open");
    await saved.press("danger");
    expect(saved.craft.steps).toHaveLength(1);
    // Nothing was done to it since.
    await saved.on(0, "open");
    expect(saved.question).toBeUndefined();
    // What was done to the copied item is still there.
    await saved.press("leave");
    expect(saved.craft.steps).toHaveLength(2);
    saved.close();
  });

  it("can be renamed, replaced and deleted", async () => {
    keep([{ id: "a", kind: "craft", name: "Old", saved: 1, version: 1, about: { label: "", steps: 0 } }, { id: "b", kind: "craft", name: "Twin", saved: 2, version: 1, about: { label: "", steps: 0 } }]);
    const saved = await crafts(rareGloves);
    await saved.chaos();
    await saved.save("Twin");
    // The last one first, and two may have a name.
    expect(saved.names).toEqual(["Twin", "Twin", "Old"]);

    await saved.on(2, "rename");
    await enter(only(saved.root.all("input", "new-name")), "  Base ");
    await saved.press("rename-ok");
    expect(kept().find(({ id }) => id === "a")!.name).toBe("Base");

    const stepsOf = (id: string) => kept().find((entry) => entry.id === id)?.about.steps;
    await saved.on(2, "replace");
    expect(stepsOf("a")).toBe(0);
    await saved.press("danger");
    expect(stepsOf("a")).toBe(1);

    const place = saved.rows.findIndex(({ text }) => /0 steps/.test(text));
    await saved.on(place, "delete");
    await saved.press("cancel");
    expect(kept()).toHaveLength(3);
    await saved.on(place, "delete");
    await saved.press("danger");
    expect(kept().map(({ id }) => id)).not.toContain("b");
    expect(saved.rows).toHaveLength(2);
    saved.close();
  });

  it("isn't said to be saved when it couldn't be", async () => {
    const saved = await crafts(rareGloves);
    isFull = true;
    await saved.save("Lost");
    expect([saved.said("error"), saved.said("done"), saved.name.props.value]).toEqual([expect.stringContaining("disk full"), "", "Lost"]);
    saved.close();
  });

  it("shows up when another window saves it", async () => {
    const saved = await crafts();
    keep([{ id: "z", kind: "craft", name: "From there", saved: 1 }]);
    for (const hear of app.hearing) hear();
    await settled();
    expect(saved.names).toEqual(["From there"]);
    saved.close();
  });
});

describe("a trade", () => {
  const site = async (saved: SavedPage) => {
    app.openUrl.mockReset();
    await saved.press("site");
    return only(app.openUrl.mock.calls)[0] as string;
  };

  it("fills the form again, and asks nothing of the site", async () => {
    let saved = await trades(rareGloves);
    await enter(saved.root.all("select", "status")[0]!, "any");
    const url = await site(saved);
    await saved.save("To sell");
    saved.close();

    saved = await trades();
    await saved.on(0, "open");
    expect(only(saved.root.all("p", "meta")).text).toMatch(/To sell.*Standard/);
    expect(await site(saved)).toBe(url);
    await enter(saved.root.all("select", "status")[0]!, "online");
    expect(await site(saved)).not.toBe(url);
    await saved.on(0, "open");
    expect(saved.question).toContain("isn't saved");
    await saved.press("danger");
    expect(await site(saved)).toBe(url);
    expect(app.invoke.mock.calls.map(([command]) => command as string).filter((command) => command.startsWith("trade_"))).toEqual([]);
    saved.close();

    const other = await crafts();
    expect(other.names).toEqual([]);
    other.close();
  });

  it("of the exchange opens on the exchange", async () => {
    let saved = await trades(currency);
    expect(saved.name.props.value).toMatch(/→ Divine Orb$/);
    await saved.save();
    saved.close();
    saved = await trades(rareGloves);
    const isExchange = () => only(saved.root.all("button", "tab-exchange")).props["aria-pressed"];
    expect(isExchange()).toBe(false);
    await saved.on(0, "open");
    expect(isExchange()).toBe(true);
    saved.close();
  });
});

it("one that is damaged says so, and changes nothing else", async () => {
  const damaged = [{ name: "Cut", kind: "craft", data: { start: "cu" } }, { name: "Empty", kind: "craft" }, { name: "Five", kind: "trade", data: 5 }];
  keep(damaged.map((entry, place) => ({ id: String(place), saved: 9 - place, ...entry })));
  const saved = await crafts(rareGloves);
  const before = saved.craft.side.text;
  for (const row of [0, 1]) {
    await saved.on(row, "open");
    expect(saved.said("error")).toContain(`${damaged[row]!.name} can't be opened`);
    expect(saved.craft.side.text).toBe(before);
  }
  saved.close();
  const other = await trades();
  // The page remembers what was in it.
  await other.press("clear");
  await other.on(0, "open");
  expect(other.said("error")).toContain("Five can't be opened");
  other.close();
  expect(kept()).toHaveLength(3);
});
