// @vitest-environment view
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { modData } from "../data/mod-data";
import { readItem } from "../item/item";
import { CraftPage } from "../testing/craft-page";
import { mounted } from "../testing/mounted";
import { click } from "../testing/view-nodes";

vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
});
import AdvancedCrafting from "./AdvancedCrafting.vue";
import { craftMethods, INSTILLING } from "./methods";

beforeAll(() => { vi.stubGlobal("document", { activeElement: null }); });
afterAll(() => { vi.unstubAllGlobals(); });

const COPIES = import.meta.glob<string>("../item/fixtures/{currency-divine,magic-sword,normal-flask,normal-relic,rare-gloves,rare-waystone,unique-belt}.txt", { query: "?raw", import: "default", eager: true });
const copyOf = (name: string) => COPIES[`../item/fixtures/${name}.txt`]!;
const NAMES = craftMethods(modData).map(({ name }) => name).sort();
async function on(copy: string) {
  const { root, close } = await mounted(AdvancedCrafting, { item: readItem(copy)!, units: ["exalted"], showChances: true });
  return { page: new CraftPage(root), close };
}

it("lists every method, whatever the item", async () => {
  for (const copy of Object.values(COPIES)) {
    const { page, close } = await on(copy);
    expect((await page.names()).sort()).toEqual(NAMES);
    close();
  }
}, 60_000);

it("opens each of them", async () => {
  const { page, close } = await on(copyOf("rare-gloves"));
  const buttons = (await page.list()).length;
  for (let place = 0; place < buttons; place++) {
    const button = page.root.all("button", "method")[place]!;
    const name = button.all("span", "text")[0]!.children[0]!.text.trim();
    await click(button);
    expect(page.root.all("h3", "name")[0]!.text).toContain(name);
    await page.press("all");
  }
  close();
}, 120_000);

it("wants the modifier that goes to be marked on the item before it shows a result", async () => {
  const { page, close } = await on(copyOf("rare-gloves"));
  const asking: string[] = [];
  for (const name of await page.names((method) => !method.hasClass("off"))) {
    await page.choose(name);
    if (!page.side.all("div", "ask").length) { expect(page.marks, name).toEqual([]); continue; }
    asking.push(name);
    const seen = () => [page.marked.length, page.results.length > 0];
    const before = seen();
    await page.mark(0);
    const after = seen();
    await page.mark(0);
    expect([before, after, seen()], name).toEqual([[0, false], [1, true], [0, false]]);
  }
  expect(asking).toEqual(expect.arrayContaining(["Chaos Orb", "Orb of Annulment"]));
  expect(asking.length).toBeGreaterThan(10);
  close();
}, 120_000);

it("forgets the marks with what they were for", async () => {
  const { page, close } = await on(copyOf("rare-gloves"));
  await page.choose("Orb of Annulment");
  await page.mark(1);
  await page.choose("Chaos Orb");
  expect(page.marked).toEqual([]);
  await page.mark(1);
  await page.press("omen");
  expect(page.marked).toEqual([]);
  // The omen leaves only one side to it.
  expect(page.marks).toHaveLength(3);
  close();
});

it("does, undoes and starts again, on the copy alone", async () => {
  const { page, close } = await on(copyOf("rare-gloves"));
  await page.choose("Orb of Annulment");
  const lines = () => page.marks.map((mark) => mark.all("span", "line").map(({ text }) => text).join());
  const all = lines();
  const annul = async (place: number) => { await page.mark(place); await page.take(); };
  await annul(1);
  expect(lines()).toEqual(all.filter((_, place) => place !== 1));
  await annul(0);
  expect([page.steps.length, page.marked.length]).toEqual([2, 0]);
  await page.mark(0);
  await page.press("undo");
  expect([page.steps.length, page.marked.length, lines().length]).toEqual([1, 0, all.length - 1]);
  await page.press("reset");
  expect([page.steps.length, lines()]).toEqual([0, all]);
  close();
});

it("tags what a step gives, and nothing of the copied item", async () => {
  const flask = await on(copyOf("normal-flask"));
  await flask.page.choose("Orb of Transmutation");
  await flask.page.take();
  expect([flask.page.steps.length, flask.page.changes]).toEqual([1, ["Added"]]);
  await flask.page.press("undo");
  expect([flask.page.steps.length, flask.page.changes]).toEqual([0, []]);
  flask.close();

  // An enchantment too.
  const { page, close } = await on(copyOf("rare-gloves"));
  const extras = () => page.side.all("li", "extra").map((extra) => extra.all("span", "change").map(({ text }) => text));
  const copied = extras();
  await page.choose("Vaal Orb");
  await page.take(1);
  expect(extras()).toEqual([["Added"], ...copied]);
  close();
});

it("says on which side a guaranteed modifier goes, and whether there is room", async () => {
  const { page, close } = await on(copyOf("rare-gloves"));
  const kinds = (of = page.root.all("div", "targets")[0]!) => of.all("span", "kind").map(({ text }) => text);
  await page.choose("Perfect Essence of Opulence");
  expect(kinds()[0]).toBe("Suffix, full");
  await page.mark(0);
  expect(kinds(page.stage)).toEqual(["Suffix"]);
  await page.choose("Orb of Annulment");
  await page.mark(page.marks.length - 1);
  await page.take();
  await page.choose("Perfect Essence of Opulence");
  expect(kinds()[0]).toBe("Suffix, 1 free");
  await page.choose("Essence of Delirium");
  expect(new Set(kinds())).toEqual(new Set(["Prefix or suffix: not known"]));
  close();
});

it("instils an amulet, found by its emotions", async () => {
  const { page, close } = await on("Item Class: Amulets\nRarity: Rare\nTest Charm\nGold Amulet\n--------\nItem Level: 75\n--------\nAllocates Something New (enchant)\n--------\n{ Prefix Modifier \"Virile\" (Tier: 3) — Life }\n+92(85-99) to maximum Life");
  await page.choose(INSTILLING);
  const picker = () => page.root.all("div", "instil")[0]!;
  const passives = () => picker().all("button", "passive").map(({ text }) => text);
  const enchanted = () => page.side.all("li", "extra").map((extra) => [extra.all("span", "line")[0]!.text, extra.hasClass("changed")]);
  const place = async (...names: string[]) => { for (const name of names) await click(picker().all("button", "emotion").find(({ text }) => text.startsWith(name))!); };
  expect(picker().all("div", "has")[0]!.text).toContain("Not in Garimpo's data");

  const RIGHT = ["Liquid Envy", "Concentrated Liquid Suffering", "Concentrated Liquid Isolation"];
  await place(...[...RIGHT].reverse());
  expect(picker().all("button", "emotion")).toEqual([]);
  expect(passives().filter((text) => text.includes("Cataclysm"))).toEqual([expect.stringContaining("Other order")]);
  for (const _ of RIGHT) await click(picker().all("button", "placed")[0]!);
  await place(...RIGHT);
  expect(passives()[0]).toMatch(/^Cataclysm(?!.*Other order)/s);
  // Seen first, then added.
  expect(picker().all("button", "apply")).toEqual([]);
  await click(picker().all("button", "passive")[0]!);
  await click(picker().all("button", "apply")[0]!);
  expect(enchanted()).toEqual([["Allocates Cataclysm", true]]);
  expect(page.steps[0]!.text).toContain(`Emotions, in order: ${RIGHT.join(", ")}`);
  await page.press("undo");
  expect(enchanted()).toEqual([["Allocates Something New", false]]);
  close();
});
