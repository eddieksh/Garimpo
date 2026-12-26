import { expect, it } from "vitest";
import { EXAMPLES, KINDS, LOOKS, atLeast, demandOf, demandSearch, looked, newSample, nextLook, nextStep, noDemand, outcome, stillGood, type Outcome } from "./demand";

const HOUR = 3_600_000, NOW = 1_800_000_000_000;
const seen = (kind: string, gone: boolean, stats: string[] = [], hours = gone ? 1 : 6, price = 100): Outcome => ({ kind, at: NOW - 7 * HOUR, price, stats, hours, gone });
const outcomes = (kind: string, gone: number, left: number) => [
  ...Array.from({ length: gone }, (_, i) => seen(kind, true, ["1", "2"], 1, 100 + i)), ...Array.from({ length: left }, () => seen(kind, false, ["2"])),
];
const ids = (count: number) => Array.from({ length: count }, (_, i) => `id${i}`);

it("asks for the rare items just listed, one of each seller", () => {
  const { query, sort } = demandSearch("armour.boots");
  expect(query.filters.trade_filters.filters).toMatchObject({ indexed: { option: "1hour" }, collapse: { option: "true" }, price: { min: 1, max: 50, option: "divine" } });
  expect([query.status.option, query.filters.type_filters.filters.category.option, sort.indexed]).toEqual(["securable", "armour.boots", "desc"]);
});
it("reads what became of an offer: its price, its modifiers, how long it was on sale", () => {
  const listing = { price: { amount: 2, currency: "divine" }, indexed: new Date(NOW + 2 * HOUR).toISOString() };
  const item = { explicitMods: [{ hash: "stat.explicit.stat_12" }, { hash: "stat.explicit.stat_12" }, "text alone"], desecratedMods: [{ hash: "stat.desecrated.stat_7" }] };
  const worth = (currency: string) => (currency === "divine" ? 300 : undefined);
  const read = (answer: object | null) => outcome("jewel", NOW, answer, worth, NOW + 6 * HOUR);
  expect(read({ id: "x", listing, item })).toEqual({ kind: "jewel", at: NOW, price: 600, stats: ["12", "7"], hours: 6, gone: false });
  expect(read({ id: "x", gone: true, listing, item })).toMatchObject({ hours: 2, gone: true });
  // Without a time that can be so, the time of the look.
  expect(read({ id: "x", gone: true, listing: { ...listing, indexed: "" }, item })).toMatchObject({ hours: 6 });
  expect(read({ id: "x", gone: true, listing: { ...listing, indexed: new Date(NOW - HOUR).toISOString() }, item })).toMatchObject({ hours: 0 });
  // What the site no longer knows says nothing, neither gone nor there.
  for (const unknown of [null, { id: "x" }, { id: "x", listing: { price: { amount: 2, currency: "mirror" } } }]) expect(read(unknown)).toBeUndefined();
});
it("samples each kind, looks by tens when it is time, then rests", () => {
  expect(nextStep(noDemand(), NOW)).toEqual({ sample: KINDS[0] });
  const fresh = { ...noDemand(), samples: [newSample(KINDS[0], "s", ids(130), NOW)] };
  expect(fresh.samples[0]!.todo).toHaveLength(50);
  expect(nextStep(fresh, NOW)).toEqual({ sample: KINDS[1] });
  expect(nextStep(fresh, NOW + LOOKS[0])).toEqual({ look: fresh.samples[0], ids: ids(10) });
  const all = { ...noDemand(), outcomes: KINDS.map((kind) => ({ ...seen(kind, false), at: NOW })) };
  expect(nextStep(all, NOW + 2 * HOUR)).toBeUndefined();
  expect(nextStep(all, NOW + 3 * HOUR)).toEqual({ sample: KINDS[0] });
});
it("looks twice at an offer, or once at one already gone", () => {
  const start = { ...noDemand(), samples: [newSample("jewel", "s", ["a", "b", "c"], NOW)] };
  const half = looked(start, start.samples[0]!, ["a"], { a: seen("jewel", true) }, NOW);
  expect(half.samples[0]).toMatchObject({ looks: 0, todo: ["b", "c"] });
  // One of them the site doesn't know: it isn't asked for again.
  const first = looked(half, half.samples[0]!, ["b", "c"], { b: seen("jewel", false, [], 1) }, NOW);
  expect(first.samples[0]).toMatchObject({ looks: 1, todo: ["b"] });
  expect(demandOf(first)).toMatchObject([{ kind: "jewel", gone: 1, of: 2 }]);
  const second = looked(first, first.samples[0]!, ["b"], { b: seen("jewel", true, [], 5) }, NOW);
  expect(second.samples).toEqual([]);
  expect(second.outcomes.map(({ gone, hours }) => [gone, hours])).toEqual([[true, 1], [true, 5]]);
  // A search that found nothing.
  const none = { ...noDemand(), samples: [newSample("jewel", "s", [], NOW)] };
  expect(looked(none, none.samples[0]!, [], {}, NOW)).toEqual(noDemand());
});
it("forgets what is two days old", () => {
  const data = { ...noDemand(), samples: [newSample("jewel", "s", ids(1), NOW)], outcomes: outcomes("jewel", 1, 1) };
  expect(stillGood(data, NOW + 20 * HOUR)).toEqual(data);
  expect(stillGood(data, NOW + 48 * HOUR)).toEqual(noDemand());
});
it("goes by the time on sale, not by how many were looked at", () => {
  // The same 10 gone of 20: in an hour, or in twelve.
  const of = (kind: string, hours: number) => Array.from({ length: 20 }, (_, i) => seen(kind, i < 10, [], hours));
  const [fast, slow] = demandOf({ ...noDemand(), outcomes: [...of("jewel", 12), ...of("weapon.bow", 1)] });
  expect([fast!.kind, slow!.kind]).toEqual(["weapon.bow", "jewel"]);
  expect(slow!.share).toBeCloseTo(1 - Math.exp(-6 / 24));
});
it("puts first what surely leaves fastest, not a lucky one", () => {
  const rows = demandOf({ ...noDemand(), outcomes: [...outcomes("jewel", 1, 2), ...outcomes("weapon.bow", 30, 70), ...outcomes("armour.boots", 0, 100)] });
  expect(rows.map(({ kind }) => kind)).toEqual(["weapon.bow", "jewel", "armour.boots"]);
  expect(atLeast(0)).toBe(0);
  expect(atLeast(10)).toBeCloseTo(6.2, 1);
});
it("names the modifiers those gone have more often, not what all have, nor what chance gives", () => {
  const [row] = demandOf({ ...noDemand(), outcomes: outcomes("weapon.bow", 9, 9) });
  expect(row!.wanted).toEqual([{ stat: "1", gone: 1, left: 0 }]);
  expect(row!.price).toBe(104);
  expect(demandOf({ ...noDemand(), outcomes: outcomes("weapon.bow", 5, 40) })[0]!.wanted).toEqual([]);
  const near = [...Array.from({ length: 10 }, (_, i) => seen("jewel", true, i < 5 ? ["9"] : [])), ...Array.from({ length: 10 }, (_, i) => seen("jewel", false, i < 4 ? ["9"] : []))];
  expect(demandOf({ ...noDemand(), outcomes: near })[0]!.wanted).toEqual([]);
});
it("keeps whole the last few that went, as something to craft", () => {
  const item = { baseType: "Solar Amulet", typeLine: "Solar Amulet", ilvl: 82, implicitMods: [{ description: "+12 to [Spirit]" }], explicitMods: [{ description: "+3 to Level of all [Projectile] Skills", hash: "stat.explicit.stat_1", mods: [{ tier: "S1" }] }] };
  const answer = (gone: boolean, hours: number) => ({ id: "x", gone, listing: { price: { amount: 1, currency: "divine" }, indexed: new Date(NOW + hours * HOUR).toISOString() }, item });
  const read = (gone: boolean, hours: number) => outcome("jewel", NOW, answer(gone, hours), () => 300, NOW + 6 * HOUR)!;
  expect(read(true, 1).item).toEqual({ base: "Solar Amulet", ilvl: 82, lines: [{ text: "+3 to Level of all Projectile Skills", tier: "S1" }] });
  expect(read(false, 1).item).toBeUndefined();
  const all = [1, 5, 2, 4, 3, 0, 1.5, 2.5].map((hours) => read(true, hours));
  const { outcomes } = stillGood({ ...noDemand(), outcomes: all }, NOW + 6 * HOUR);
  expect(outcomes).toHaveLength(8);
  expect(outcomes.filter((one) => one.item)).toHaveLength(EXAMPLES);
  expect(demandOf({ ...noDemand(), outcomes })[0]!.examples.map(({ hours }) => hours)).toEqual([5, 4, 3, 2.5, 2, 1.5]);
});
it("says when it looks next", () => {
  expect(nextLook(noDemand())).toBeUndefined();
  const samples = [{ ...newSample("jewel", "s", ids(1), NOW), looks: 1 }, newSample("weapon.bow", "s", ids(1), NOW + HOUR)];
  expect(nextLook({ ...noDemand(), samples })).toBe(NOW + 2 * HOUR);
});
