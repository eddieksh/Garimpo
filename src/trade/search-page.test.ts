// @vitest-environment view
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { modData } from "../data/mod-data";
import currency from "../item/fixtures/currency-divine.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import official from "../item/fixtures/trade-filters-official.json";
import { readItem, type CopiedItem } from "../item/item";
import { mounted, only, settled } from "../testing/mounted";
import { click, enter, type ViewNode } from "../testing/view-nodes";
import { startFromItem } from "./advanced-search";

const { invoke, openUrl } = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(), openUrl: vi.fn() };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));
import AdvancedTrading from "./AdvancedTrading.vue";

beforeAll(() => { vi.stubGlobal("document", { activeElement: null }); });
afterAll(() => { vi.unstubAllGlobals(); });

const OFFER = { exchange: { currency: "exalted", amount: 270 }, item: { currency: "divine", amount: 1, stock: 9 } };
const answers: Record<string, (args: { ids: string[] }) => unknown> = {
  price_leagues: () => [{ name: "Standard", displayName: "Standard", hardcore: false, indexed: true }],
  trade_search: () => ({ id: "s1", total: 5000, result: [...Array(25).keys()].map((place) => `l${place}`) }),
  trade_fetch: ({ ids }) => ids.map((id) => ({ id, listing: { price: { amount: 5, currency: "divine" }, account: { name: "Seller#1" }, indexed: "2026-12-22T00:00:00Z" }, item: { typeLine: "Gold Ring", ilvl: 80 } })),
  trade_exchange: () => ({ total: 1, result: { a: { id: "a", listing: { account: { name: "X#1" }, offers: [OFFER] } } } }),
};
beforeEach(() => {
  invoke.mockReset();
  invoke.mockImplementation(async (command: string, args: { ids: string[] }) => answers[command]?.(args) ?? false);
});
const sent = (command: string) => invoke.mock.calls.flatMap(([name, args]) => (name === command ? [args] : []));

class Page {
  constructor(readonly root: ViewNode, readonly close: () => void) {}
  button(kind: string, place = 0) { return this.root.all("button", kind)[place]!; }
  async press(kind: string, place = 0) { await click(this.button(kind, place)); await settled(); }
  /** What the site would be opened with. */
  async site() {
    openUrl.mockReset();
    await click(this.button("site"));
    return JSON.parse(new URL(only(openUrl.mock.calls)[0]).searchParams.get("q")!);
  }
  async query() { return (await this.site()).query; }
  /** With nothing asked, and every section open. */
  async blank() {
    await this.press("clear");
    for (const fold of this.root.all("button", "fold")) if (!fold.props["aria-expanded"]) await click(fold);
    return this;
  }
  get status() { return this.root.all("select", "status")[0]!; }
  filter(key: string) { return only(this.root.all("div", "filter").filter(({ props }) => props["data-filter"] === key)); }
  async tick(kind: string) { await (this.root.all("input", kind)[0]!.props.onChange as () => unknown)(); }
}
async function open(item: CopiedItem | null = null) {
  const { root, close } = await mounted(AdvancedTrading, { item, league: "Standard", back: "Close" });
  return new Page(root, close);
}

it("has every filter of the site, each with its choices, and asks what the site would", async () => {
  type Filter = { id: string; text?: string; minMax?: boolean; input?: unknown; option?: { options: { id: string | null; text: string }[] } };
  const page = await (await open()).blank();
  let asked = 0;
  for (const { id: section, filters } of official.result as { id: string; filters: Filter[] }[]) for (const { id, text, minMax, input, option } of filters) {
    const isStatus = section === "status_filters", key = `${section}.${id}`;
    const now = async () => { asked++; const query = await page.query(); return isStatus ? query.status : query.filters?.[section]?.filters?.[id]; };
    if (!isStatus) expect(page.filter(key).text).toContain(text);
    if (option) {
      const select = isStatus ? page.status : page.filter(key).all("select")[0]!;
      expect(select.options.map(({ props }) => props.value), key).toEqual(option.options.map((one) => one.id ?? ""));
      for (const one of option.options) {
        await enter(select, one.id ?? "");
        expect(await now(), `${key} ${one.text}`).toEqual(one.id === null ? undefined : { option: one.id });
      }
      if (!isStatus) await enter(select, "");
    }
    if (minMax) {
      await enter(page.filter(key).all("input", "min")[0]!, "2,5");
      await enter(page.filter(key).all("input", "max")[0]!, "9");
      expect(await now(), key).toEqual({ min: 2.5, max: 9 });
    }
    if (input) {
      await enter(page.filter(key).all("input", "text")[0]!, " Name#1234 ");
      expect(await now(), key).toEqual({ input: "Name#1234" });
    }
  }
  expect(asked).toBe(182);
  page.close();
}, 120_000);

it("keeps a section that is off, without asking for it", async () => {
  const page = await (await open()).blank();
  await enter(page.filter("type_filters.ilvl").all("input", "min")[0]!, "80");
  await (page.root.all("label", "applied")[0]!.all("input")[0]!.props.onChange as () => unknown)();
  await settled();
  expect((await page.query()).filters.type_filters).toMatchObject({ disabled: true, filters: { ilvl: { min: 80 } } });
  await page.press("primary");
  expect(only(sent("trade_search")).query.query.filters).toBeUndefined();
  page.close();
});

it("asks the site only when told to, and for ten items at a time", async () => {
  const page = await (await open(readItem(rareGloves))).blank();
  const finder = page.root.all("input", "finder")[0]!;
  await enter(finder, "maximum life");
  await page.press("found-stat");
  await enter(finder, "");
  expect(sent("trade_search")).toEqual([]);
  await page.press("primary");
  expect(only(sent("trade_search")).query.query.stats[0].filters).toHaveLength(1);
  const fetched = () => sent("trade_fetch").map(({ ids }) => ids.length);
  expect(fetched()).toEqual([10]);
  await page.press("load-more");
  await page.press("load-more");
  expect([fetched(), page.root.all("button", "load-more")]).toEqual([[10, 10, 5], []]);
  expect(only(page.root.all("table", "listings")).all("tr")).toHaveLength(25);
  page.close();
});

it("has the site's groups of modifiers; those with weights need a login", async () => {
  const page = await (await open()).blank();
  const kinds = page.root.all("button", "new-group");
  expect(kinds.map(({ text }) => text)).toEqual(["+ And", "+ Not", "+ If", "+ Count", "+ Weighted Sum", "+ Weighted Sum v2"]);
  for (const kind of kinds) await click(kind);
  const group = (place: number) => page.root.all("section", "group")[place]!;
  for (let place = 1; place <= kinds.length; place++) {
    await enter(group(place).all("input").find(({ props }) => props.type === "search")!, "maximum life");
    await click(group(place).all("button", "stat")[0]!);
  }
  await enter(group(4).all("input", "max")[0]!, "4");
  await enter(group(5).all("input", "weight")[0]!, "3");
  const { stats } = await page.query();
  expect(stats.map(({ type, filters }: { type: string; filters: [] }) => [type, filters.length])).toEqual([["and", 0], ["and", 1], ["not", 1], ["if", 1], ["count", 1], ["weight", 1], ["weight2", 1]]);
  expect([stats[4].value, stats[5].filters[0].value]).toEqual([{ min: 1, max: 4 }, { weight: 3 }]);

  await page.press("primary");
  expect([sent("trade_search"), page.root.all("p", "error")[0]!.text]).toEqual([[], expect.stringContaining("logged in")]);
  for (const _ of ["weight", "weight2"]) await click(group(5).all("button", "remove")[0]!);
  await page.press("primary");
  expect(sent("trade_search")).toHaveLength(1);
  page.close();
});

it("starts from the item, remembers what was changed, and can start again", async () => {
  const item = readItem(rareGloves)!;
  let page = await open(item);
  expect((await page.query()).filters.type_filters.filters.category.option).toBe("armour.gloves");
  await enter(page.status, "any");
  page.close();
  page = await open(item);
  expect((await page.query()).status.option).toBe("any");
  await page.press("from-item");
  expect((await page.query()).status.option).toBe(startFromItem(item, modData).search.status);
  await page.press("clear");
  expect(await page.query()).toEqual({ status: { option: "securable" }, stats: [{ type: "and", filters: [] }] });
  page.close();
});

it("finds a Unique by its name, with no item", async () => {
  const page = await (await open()).blank();
  await enter(page.root.all("input").find(({ props }) => props.id === "trade-name")!, "headhunter");
  await page.press("name-choice");
  expect(await page.query()).toMatchObject({ name: "Headhunter", type: expect.any(String) });
  await page.press("unname");
  expect((await page.query()).name).toBeUndefined();
  page.close();
});

it("opens on the exchange for a currency, with all the site can ask there", async () => {
  const page = await open(readItem(currency));
  expect(page.button("tab-exchange").props["aria-pressed"]).toBe(true);
  await enter(page.root.all("input", "minimum")[0]!, "5");
  await enter(page.root.all("input", "account")[0]!, "Name#1");
  await page.tick("fulfillable");
  await page.tick("collapse");
  await enter(page.status, "any");
  const want = page.root.all("section", "want")[0]!;
  await enter(want.all("input")[0]!, "mirror of");
  await click(want.all("button", "pick")[0]!);
  await page.press("primary");
  expect(only(sent("trade_exchange")).query.query).toEqual({ status: { option: "any" }, have: ["exalted", "chaos"], want: ["divine", "mirror"], minimum: 5, fulfillable: true, account: "Name#1", collapse: true });
  expect(only(page.root.all("table", "offers")).text).toContain("Divine Orb");
  expect((await page.site()).exchange.minimum).toBe(5);
  page.close();
});
