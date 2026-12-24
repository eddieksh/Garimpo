// @vitest-environment view
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, nextTick, reactive } from "vue";
import modData from "../data/mod-data.json";
import type { ModData } from "../data/game-data";
import { language } from "../i18n/i18n";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { readItem } from "../item/item";
import { click, createViewApp, ViewNode } from "../testing/view-nodes";
import { exchangeOffers, exchangeQuery, exchangeUrl, marketName, sortOffers, type Offer } from "./exchange";
import MarketView from "./MarketView.vue";
import { prices } from "./prices";

const { invoke, openUrl } = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  return { invoke: vi.fn(), openUrl: vi.fn() };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));

const data = modData as unknown as ModData;
const pile = (name: string, count = "1/10", kind = "Stackable Currency", rarity = "Currency") =>
  readItem(`Item Class: ${kind}\nRarity: ${rarity}\n${name}\n--------\nStack Size: ${count}\n--------\nRight click this item.`)!;

describe("what is sold on the exchange", () => {
  it("is what comes in stacks, by its name", () => {
    for (const [name, kind, rarity] of [["Divine Orb"], ["Lesser Essence of Sorcery"], ["Liquid Disgust"], ["Soul Core of Opiloti", "Socketable"], ["Victorious Fate", "Trial Coins", "Normal"]]) expect(marketName(pile(name!, "1/10", kind, rarity), data)).toBe(name);
    expect(marketName(pile("A New Orb"), data)).toBeUndefined();
    // poe.ninja can know it before we do.
    expect(marketName(pile("A New Orb"), data, { "A New Orb": 3 })).toBe("A New Orb");
  });
  it("isn't equipment, nor a gem, which has levels", () => {
    expect(marketName(readItem(rareGloves)!, data)).toBeUndefined();
    const orb = pile("Divine Orb");
    expect(marketName({ ...orb, rarity: "Unique" }, data)).toBeUndefined();
    expect(marketName({ ...orb, gem: {} as never }, data)).toBeUndefined();
  });
  it("is searched for in the league, from sellers who can sell now", () => {
    const url = new URL(exchangeUrl("Liquid Disgust", data, "Rise of the Abyssal")!);
    expect(url.origin + url.pathname).toBe("https://www.pathofexile.com/trade2/exchange/poe2/Rise%20of%20the%20Abyssal");
    expect(JSON.parse(url.searchParams.get("q")!)).toEqual({ exchange: { status: { option: "online" }, have: ["exalted", "divine", "chaos"], want: ["liquid-disgust"] } });
    expect(exchangeUrl("Nothing", data, "Standard")).toBeUndefined();
    expect(exchangeQuery("chaos", "securable")).toMatchObject({ query: { status: { option: "securable" }, want: ["chaos"] }, sort: { have: "asc" } });
  });
});

/** As the site answers. */
const listing = (id: string, account: string, currency: string, pay: number, get: number, more: object = {}) =>
  ({ id, listing: { indexed: "2026-12-20T10:00:00Z", account: { name: account, lastCharacterName: `${account} plays` }, offers: [{ exchange: { currency, amount: pay }, item: { currency: "divine", amount: get, stock: 9 } }], ...more } });

describe("the sellers' offers", () => {
  it("are read one by one, whatever is missing", () => {
    const answer = { result: { a: listing("a", "Seller#1234", "chaos", 3, 12, { hideout_token: "ticket" }), b: { id: "b", listing: { account: { name: "Quiet#1" }, offers: [{}] } }, c: null as never, d: { id: "d" } } };
    expect(exchangeOffers(answer)).toEqual([
      { id: "a-0", item: "divine", price: 0.25, currency: "chaos", pay: 3, get: 12, stock: 9, seller: "Seller#1234 plays", account: "Seller#1234", indexed: "2026-12-20T10:00:00Z", hideoutToken: "ticket" },
      { id: "b-0", item: "", price: 0, currency: "", pay: 0, get: 1, stock: 0, seller: "Quiet", account: "Quiet#1", indexed: "", hideoutToken: undefined },
    ]);
    expect(exchangeOffers({})).toEqual([]);
  });
  it("the cheapest first, in any currency; what can't be compared last, in one same order", () => {
    const offers = ([["div", 1, "divine"], ["odd", 9, "mirror"], ["ch", 3, "chaos"], ["free", 0, "exalted"], ["ex", 40, "exalted"], ["odd2", 2, "mirror"], ["ch2", 3, "chaos"]] as const).map(([id, price, currency]) => ({ id, price, currency }) as Offer);
    const rates = { divine: 100, chaos: 10, exalted: 1, mirror: undefined };
    const sorted = ["ch", "ch2", "ex", "div", "free", "odd2", "odd"];
    expect(sortOffers(offers, rates).map(({ id }) => id)).toEqual(sorted);
    expect(sortOffers([...offers].reverse(), rates).map(({ id }) => id)).toEqual(sorted);
    for (const none of [{}, { divine: 0, chaos: NaN, exalted: -1 }]) expect(sortOffers(offers, none).map(({ id }) => id)).toEqual(["ch", "ch2", "div", "ex", "free", "odd2", "odd"]);
    expect(offers[0]!.id).toBe("div");
  });
});

describe("the page of something that comes in stacks", () => {
  let close = () => {};
  const props = reactive({ item: pile("Divine Orb", "20/40"), name: "Divine Orb", units: ["exalted"], league: "Standard", sellers: true, options: { account: "me#1" } as object });
  const advanced = vi.fn();
  function open(change: Partial<typeof props> = {}) {
    Object.assign(props, { item: pile("Divine Orb", "20/40"), league: "Standard", sellers: true }, change);
    const root = new ViewNode("root");
    const app = createViewApp({ render: () => h(MarketView, { ...props, onAdvanced: advanced }) });
    app.mount(root);
    close = () => app.unmount();
    return root;
  }
  const settled = async () => { for (let turn = 0; turn < 8; turn++) await nextTick(); };
  beforeEach(() => {
    language.value = "en";
    prices.error = "";
    prices.snapshot = { league: "Standard", fetchedAt: 1, values: { "Divine Orb": 300 }, units: { exalted: 2, chaos: 20, divine: 300 }, trends: { "Divine Orb": { change: -12.4, days: [0, -5, null, -12.4], volume: 6000 } }, leagueUrl: "standard", pages: { "Divine Orb": "currency/divine-orb" } };
    invoke.mockImplementation(async () => ({ total: 3, result: [listing("a", "one#1", "exalted", 200, 1), listing("b", "me#1", "exalted", 1, 1), listing("c", "two#1", "chaos", 7, 1)] }));
  });
  afterEach(() => { close(); invoke.mockReset(); openUrl.mockReset(); advanced.mockReset(); });

  it("tells its price, that of the stack and how it changed, and asks for the sellers once", async () => {
    const root = open();
    await settled();
    expect(root.all("dd").map(({ text }) => text.trim())).toEqual(["150 ex", "3,000 ex", "3,000 ex", "-12%"]);
    expect(root.all("path")[0]!.props.d).toMatch(/^M0\.0 /);
    expect(invoke.mock.calls.map(([command]) => command).filter((command) => command === "trade_exchange")).toHaveLength(1);
    // The user's own offer isn't one to buy, and 7 chaos are 70 exalted.
    expect(root.all("td", "price").map(({ text }) => text.trim())).toEqual(["7  Chaos", "200  Exalted"]);
    expect(root.text).toContain("3 sellers on the exchange");
    await click(root.all("button", "again")[0]!);
    await settled();
    expect(invoke.mock.calls.filter(([command]) => command === "trade_exchange")).toHaveLength(2);
    await click(root.all("button", "advanced")[0]!);
    expect(advanced).toHaveBeenCalledOnce();
    await click(root.all("button", "site")[0]!);
    expect(openUrl.mock.calls[0]![0]).toContain("/exchange/poe2/Standard?q=");
  });
  it("without the sellers, the site isn't asked", async () => {
    const root = open({ sellers: false });
    await settled();
    expect(invoke.mock.calls.filter(([command]) => command === "trade_exchange")).toEqual([]);
    expect(root.all("section", "sellers")).toEqual([]);
  });
  it("without a league nothing is asked; it is as soon as there is one", async () => {
    const root = open({ league: "" });
    await settled();
    expect(root.all("p", "error")[0]!.text).toContain("Current league not known yet");
    expect(root.all("button", "site")).toEqual([]);
    props.league = "Standard";
    await settled();
    expect(root.all("p", "error")).toEqual([]);
    expect(invoke.mock.calls.filter(([command]) => command === "trade_exchange")).toHaveLength(1);
  });
  it("an answer for the item before isn't shown for this one", async () => {
    let arrive = (_: unknown) => {};
    invoke.mockImplementationOnce(() => new Promise((resolve) => { arrive = resolve; }));
    const root = open();
    props.item = pile("Divine Orb", "2/40");
    await settled();
    arrive({ total: 999, result: [] });
    await settled();
    expect(root.text).toContain("3 sellers");
  });
  it("what went wrong is told, in the user's language, and can be tried again", async () => {
    language.value = "pt";
    prices.snapshot = null;
    prices.error = "poe.ninja lists no current league";
    invoke.mockRejectedValue("wait:12");
    const root = open();
    await settled();
    expect(root.text).toContain("o poe.ninja não lista nenhuma liga atual");
    expect(root.all("p", "error")[0]!.text).toContain("12 s");
    expect(root.all("button", "again")).toHaveLength(1);
  });
});
