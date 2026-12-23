import { describe, expect, it } from "vitest";
import { craftContext } from "../craft/craft-item";
import { currentState, newSession, type CraftSession } from "../craft/craft-session";
import { INSTIL_PASSIVES } from "../craft/instilling";
import { methodStatus } from "../craft/method-status";
import { craftMethods, INSTILLING } from "../craft/methods";
import { activeOmens, startCraft, type CraftStage } from "../craft/simulate";
import { modData } from "../data/mod-data";
import from033 from "../item/fixtures/saved-craft-0.3.33.json";
import { readItem } from "../item/item";
import { buildQuery, emptySearch, setFilter, startFromItem, type AdvancedSearch } from "../trade/advanced-search";
import { buildExchangeQuery, emptyExchange } from "../trade/exchange-search";
import { asSaved, readEntry } from "./entry";
import { aboutCraft, itemLabel, mainMethod, openCraft, packCraft, type CraftDraft } from "./saved-craft";
import { openTrade, packTrade, tradeLabel, type TradeForm } from "./saved-trade";

const COPIES = Object.entries(import.meta.glob<string>("../item/fixtures/*.txt", { query: "?raw", import: "default", eager: true }));
const ITEMS = COPIES.flatMap(([file, copy]) => { const item = readItem(copy); return item ? [{ file, item }] : []; });
const gloves = ITEMS.find(({ file }) => file.endsWith("rare-gloves.txt"))!.item;
const METHODS = craftMethods(modData);
const NOTHING_READ = [undefined, null, 3, "x", [], {}];
/** As it is read in the file, where any of it can be wrong. */
const inFile = (value: unknown) => asSaved(value) as any;

// ---- Crafts

const IDLE: CraftDraft = { method: null, omens: [], marks: [] };
/** The first answer to each question. */
function answered(stage: CraftStage, passive: number): CraftStage {
  switch (stage.type) {
    case "mods": return stage.next([stage.options.find(({ blocked }) => !blocked)!.index]);
    case "family": { const [family] = [...stage.prefixes, ...stage.suffixes]; return stage.next(family!, family!.tiers[0]!); }
    case "instil": return stage.next(INSTIL_PASSIVES[passive]!);
    case "text": return stage.next(0);
    case "number": return stage.next(stage.min, false);
    case "blocked": throw new Error("It can't be done");
    default: return stage.type === "done" ? stage : stage.next();
  }
}
function after(session: CraftSession, name: string, { omens = [] as string[], passive = 0 } = {}): CraftSession {
  const state = currentState(session);
  const method = METHODS.find((one) => one.name === name)!;
  const context = craftContext(state.item, modData, omens, state.assumptions);
  let stage = startCraft(method, methodStatus(method, context), context, state);
  for (let turn = 0; stage.type !== "done"; turn++) {
    if (turn === 10) throw new Error(`${name} never ends`);
    stage = answered(stage, passive);
  }
  const { materials, log } = stage;
  return { ...session, steps: [...session.steps, { method, omens: activeOmens(method, context), materials, log, state: stage.state }] };
}
const STEPS = ["Chaos Orb", "Orb of Annulment", "Chaos Orb", "Divine Orb"];
const crafted = STEPS.reduce((session, name) => after(session, name), newSession(gloves));
const reopened = (session: CraftSession, draft = IDLE) => openCraft(inFile(packCraft(session, draft)), 1, modData)!;

describe("a craft", () => {
  it("is the same after the file: its steps, their omens and costs, and what was being prepared", () => {
    const session = after(crafted, "Chaos Orb", { omens: ["Omen of Whittling"] });
    const draft = { method: "Orb of Annulment", omens: ["Omen of Light"], marks: [1] };
    const back = reopened(session, draft);
    expect([inFile(back.session), back.draft, back.problems]).toEqual([inFile(session), draft, []]);
    expect(back.session.steps[4]!.omens).toEqual(["Omen of Whittling"]);
    expect(aboutCraft(back.session)).toEqual(aboutCraft(session));
    expect(aboutCraft(session)).toMatchObject({ steps: 5, materials: expect.arrayContaining([{ name: "Chaos Orb", count: 3 }]) });
    // Their methods are those of the app, so it can go on.
    expect(METHODS).toContain(back.session.steps[0]!.method);
    expect(after(back.session, "Orb of Annulment").steps).toHaveLength(6);
  });
  it("is called by its item and by the method most used", () => {
    expect(ITEMS.filter(({ item }) => !itemLabel(item)).map(({ file }) => file)).toEqual([]);
    expect([mainMethod(crafted), mainMethod(newSession(gloves))]).toEqual(["Chaos Orb", ""]);
  });
  it("can be of any item", () => {
    for (const { file, item } of ITEMS) {
      const { session, problems } = reopened(newSession(item));
      expect([problems, inFile(session.start.item)], file).toEqual([[], inFile(item)]);
    }
  });
  it("keeps the passives instilled, those Garimpo doesn't know too", () => {
    const amulet = readItem("Item Class: Amulets\nRarity: Rare\nTest Charm\nGold Amulet\n--------\nItem Level: 75\n--------\nAllocates Something New (enchant)")!;
    const session = after(after(newSession(amulet), INSTILLING), INSTILLING, { passive: 1 });
    const back = reopened(session, { ...IDLE, method: INSTILLING });
    expect([inFile(back.session), back.draft.method, back.problems]).toEqual([inFile(session), INSTILLING, []]);
  });
  it("of version 0.3.33 opens", () => {
    // It also kept the language of the game, which is always English now.
    const known = JSON.parse(JSON.stringify(from033.data), (key, value) => (["language", "itemClassLabel"].includes(key) ? undefined : value));
    const { data, version } = readEntry(from033)!;
    const { session, draft, problems } = openCraft(data, version, modData)!;
    expect([problems, inFile(packCraft(session, draft))]).toEqual([[], known]);
  });

  const LAST_READ = "Step {n} can't be read: this craft stops before it.";
  const damaged = (damage: (data: any) => void) => {
    const data = inFile(packCraft(crafted, IDLE));
    damage(data);
    return openCraft(data, 1, modData)!;
  };
  it("stops before a step that is damaged", () => {
    const { session, problems } = damaged(({ steps }) => { steps[2].state = "?"; });
    expect([session.steps.length, problems]).toEqual([2, [{ text: LAST_READ, vars: { n: 3 } }]]);
  });
  it("starts from its first step when what it started from is damaged", () => {
    const { session, problems } = damaged(({ start }) => { delete start.item.itemClass; });
    expect([session.steps.length, problems[0]!.vars]).toEqual([3, { n: 1 }]);
  });
  it("leaves out what is wrong in the item, and says how much of it", () => {
    const { session, problems } = damaged(({ start: { item } }) => { item.mods[0] = { kind: "prefix" }; item.quality = "20"; item.weapon = 7; });
    expect(problems).toEqual([{ text: "{n} modifiers of the item can't be read: they are left out.", vars: { n: 1 } }]);
    expect(session.start.item.mods).toEqual(inFile(gloves.mods.slice(1)));
    expect([session.start.item.quality, session.start.item.weapon]).toEqual([undefined, undefined]);
  });
  it("without any item isn't one", () => {
    for (const nothing of [...NOTHING_READ, { start: {} }, { start: { item: { itemClass: 1 } }, steps: [{}] }]) expect(openCraft(nothing, 1, modData)).toBeUndefined();
  });
  it("keeps the steps of a method that is gone, and names it", () => {
    const data = inFile(packCraft(crafted, { method: "Orb of Yesterday", omens: ["Omen of Yesterday"], marks: [0] }));
    Object.assign(data.steps[1], { method: "Lost Orb", omens: ["Lost Omen"] });
    const { session, draft, problems } = openCraft(data, 2, modData)!;
    expect(session.steps.map(({ method }) => method.name)).toEqual(STEPS.map((name, place) => (place === 1 ? "Lost Orb" : name)));
    expect(draft).toEqual(IDLE);
    expect(problems.map(({ text, vars }) => Object.values(vars ?? {}).join() || text)).toEqual([expect.stringContaining("Saved by a newer Garimpo"), "Lost Orb, Lost Omen", "Orb of Yesterday"]);
  });
});

// ---- Trades

const LIFE = "explicit.stat_3299347043", COLD = "explicit.stat_4220027924", FIRE = "explicit.stat_3372524247";
function form(): TradeForm {
  const search: AdvancedSearch = {
    ...emptySearch("online"), term: "ring", off: ["trade_filters"], sort: { key: `stat.${LIFE}`, dir: "desc" },
    stats: [
      { type: "and", rows: [{ id: LIFE, min: 50 }, { id: "pseudo.pseudo_number_of_empty_prefix_mods", min: 1, disabled: true }] },
      { type: "count", min: 1, max: 2, rows: [{ id: FIRE, min: 20, max: 30 }, { id: COLD }] },
      { type: "not", disabled: true, rows: [{ id: COLD }] },
      { type: "weight", min: 10, rows: [{ id: LIFE, weight: 2.5 }] },
    ],
  };
  setFilter(search, "type_filters", "category", { option: "armour.boots" });
  setFilter(search, "type_filters", "ilvl", { min: 80 });
  setFilter(search, "trade_filters", "price", { max: 5, option: "divine" });
  setFilter(search, "trade_filters", "account", { input: "Seller#1" });
  return { tab: "exchange", league: "Standard", search, exchange: { ...emptyExchange("any"), want: ["divine"], have: ["exalted"], minimum: 3, fulfillable: true, account: "Me", collapse: true } };
}

describe("a trade", () => {
  it("is the same after the file", () => {
    const back = openTrade(inFile(packTrade(form())), 1, "securable")!;
    expect(back).toEqual({ form: form(), problems: [] });
    expect([buildQuery(back.form.search, true), buildExchangeQuery(back.form.exchange)]).toEqual([buildQuery(form().search, true), buildExchangeQuery(form().exchange)]);
  });
  it("can be of any item", () => {
    for (const { file, item } of ITEMS) {
      const filled: TradeForm = { tab: "items", search: startFromItem(item, modData).search, exchange: emptyExchange(), league: "" };
      expect(openTrade(inFile(packTrade(filled)), 1, "any"), file).toEqual({ form: inFile(filled), problems: [] });
    }
  });
  it("is called by what it looks for", () => {
    const items: TradeForm = { ...form(), tab: "items" };
    expect([form(), items, { ...items, search: emptySearch() }].map(tradeLabel)).toEqual(["Exalted Orb → Divine Orb", "ring: # to maximum Life, …", ""]);
  });
  // A name of an item is kept: the site may know it before Garimpo does.
  it("leaves out what the site has no more, naming each, and never sends it", () => {
    const data = inFile(packTrade(form()));
    const { search, exchange, names } = data;
    Object.assign(search, { status: "yesterday", name: "Lost Sword", sort: { key: "beauty", dir: "desc" } });
    search.filters.type_filters.category.option = "armour.capes";
    search.filters.type_filters.shine = { min: 3 };
    search.filters.old_filters = { x: { option: "y" } };
    search.stats[0].rows[0].id = "explicit.stat_0";
    search.stats.push({ type: "maybe", rows: [] }, 5);
    exchange.want.push("lost-orb");
    Object.assign(names, { "explicit.stat_0": "+# to Yesterday", "exchange.lost-orb": "Lost Orb" });

    const back = openTrade(data, 1, "securable")!;
    expect(back.form.search).toMatchObject({ status: "securable", sort: { key: "price", dir: "asc" }, filters: { type_filters: { ilvl: { min: 80 } } } });
    // The user sees which modifier it was, off.
    expect(back.form.search.stats.map(({ rows }) => rows[0])).toEqual([{ id: "explicit.stat_0", min: 50, disabled: true }, ...form().search.stats.slice(1).map(({ rows }) => rows[0])]);
    expect(back.form.exchange.want).toEqual(["divine"]);
    const sent = JSON.stringify(buildQuery(back.form.search));
    for (const gone of ["yesterday", "Lost Orb", "beauty", "capes", "shine", "old_filters", "stat_0\""]) expect(sent).not.toContain(gone);
    const said = back.problems.map((problem) => JSON.stringify(problem));
    for (const each of ["listing type", "Lost Sword", "armour.capes, shine, x y", "+# to Yesterday", "\"n\":2", "sort order", "Lost Orb"]) expect(said.filter((one) => one.includes(each)), each).toHaveLength(1);
  });
  it("opens with whatever can still be read of it", () => {
    const { form: read } = openTrade({ search: { filters: "x", stats: [{ type: "and", rows: "x" }], off: 3, term: 5 } }, 1, "any")!;
    expect(read).toEqual({ tab: "items", search: emptySearch("any"), exchange: emptyExchange("any"), league: "" });
    for (const nothing of [...NOTHING_READ, { search: 5 }]) expect(openTrade(nothing, 1, "any")).toBeUndefined();
  });
});

it("an entry needs a name, an id and a kind to be in the list", () => {
  const least = { id: "a", kind: "craft", name: "Gloves" };
  expect(readEntry(least)).toMatchObject({ ...least, saved: 0, about: { label: "" } });
  expect(readEntry({ ...least, about: { label: 3, materials: [{ name: "Chaos Orb", count: 2 }, 4] } })!.about).toEqual({ label: "", materials: [{ name: "Chaos Orb", count: 2 }] });
  for (const wrong of [null, 3, {}, { ...least, kind: "wish" }, { ...least, id: 1 }, { ...least, name: undefined }]) expect(readEntry(wrong)).toBeUndefined();
});
