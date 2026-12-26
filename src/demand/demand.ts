// What sells fast. The trade site doesn't tell what is searched for, nor what was sold. But of an offer that left it
// still tells the item, its price and when it left. So: take the offers just listed of each kind of item, look at them
// again hours later, and count how fast they leave. Left isn't always sold (its owner may have taken it back): it
// compares kinds of items, it doesn't count sales.

import { listingItem, type ListingLine } from "../trade/offers";

type Json = Record<string, any>;

/** What players craft, as the trade site calls it. */
export const KINDS = [
  "accessory.amulet", "accessory.ring", "accessory.belt",
  "armour.helmet", "armour.chest", "armour.gloves", "armour.boots", "armour.quiver", "armour.shield", "armour.focus", "armour.buckler",
  "weapon.bow", "weapon.crossbow", "weapon.wand", "weapon.staff", "weapon.sceptre", "weapon.spear", "weapon.twomace", "weapon.warstaff", "weapon.talisman",
  "jewel",
] as const;

const HOUR = 3_600_000;
/** After the offers are listed. Between the two, most of those that leave fast have left. */
export const LOOKS = [HOUR, 6 * HOUR] as const;
/** Between two samples of a kind. With 21 kinds of 50 offers, looked at twice by tens: 420 requests in six hours, of the 1000 the site allows. */
const SAMPLE_EVERY = 3 * HOUR;
/** What a search gives. */
export const SAMPLE = 50;
/** The site answers for so many at once. */
export const AT_ONCE = 10;
/** What is wanted changes with the days. */
const KEPT_FOR = 48 * HOUR;
const KEPT = 200;
/** Whole items kept of each kind, the last gone. */
export const EXAMPLES = 6;
/** Under this many gone, how fast they go is chance. */
export const ENOUGH = 8;

/** Of rare items, by what crafting can bring: neither the junk of one Exalted Orb nor what nobody has. */
export const RANGE = { min: 1, max: 50 };
export const demandSearch = (kind: string): Json => ({
  query: {
    status: { option: "securable" },
    filters: {
      type_filters: { filters: { category: { option: kind }, rarity: { option: "rare" } } },
      trade_filters: { filters: { indexed: { option: "1hour" }, collapse: { option: "true" }, price: { ...RANGE, option: "divine" } } },
    },
  },
  sort: { indexed: "desc" },
});

/** An offer looked at. `stats`: its modifiers, by the site's number. `hours`: how long it was, or has been, on sale since it was sampled. */
export interface Outcome { kind: string; at: number; price: number; stats: string[]; hours: number; gone: boolean; /** Of one that is gone. */ item?: Example }
/** What one could craft: it went. */
export interface Example { base: string; ilvl?: number; lines: ListingLine[] }
export interface Sample {
  kind: string;
  search: string;
  at: number;
  /** How many of LOOKS are done, and the offers still to be seen in this one. */
  looks: number;
  todo: string[];
  seen: Record<string, Outcome>;
}
export interface DemandData { league: string; samples: Sample[]; outcomes: Outcome[] }
export const noDemand = (league = ""): DemandData => ({ league, samples: [], outcomes: [] });
export const newSample = (kind: string, search: string, ids: string[], at: number): Sample => ({ kind, search, at, looks: 0, todo: ids.slice(0, SAMPLE), seen: {} });

const PARTS = ["explicit", "fractured", "desecrated", "crafted"];
/** `worth`: Exalted Orbs of one of a currency, by the site's id. Nothing of an offer the site no longer knows, or whose price can't be told. */
export function outcome(kind: string, at: number, answer: Json | null, worth: (currency: string) => number | undefined, now: number): Outcome | undefined {
  const { price: asked, indexed } = answer?.listing ?? {};
  const price = asked?.amount * (worth(asked?.currency) ?? NaN);
  if (!(price > 0) || !Number.isFinite(price)) return undefined;
  const gone = answer!.gone === true;
  // Of one that is gone, the site's time is when it left.
  const until = gone ? Date.parse(indexed) || now : now;
  const mods = PARTS.flatMap((part) => (Array.isArray(answer!.item?.[`${part}Mods`]) ? answer!.item[`${part}Mods`] : []));
  const stats = mods.map((mod: Json) => /stat_(\d+)$/.exec(String(mod?.hash))?.[1]).filter((stat): stat is string => !!stat);
  return { kind, at, price, stats: [...new Set(stats)], hours: Math.min(Math.max(until, at), now) / HOUR - at / HOUR, gone, ...(gone && { item: exampleOf(answer!.item) }) };
}
function exampleOf(item: Json | undefined): Example | undefined {
  const read = listingItem(item);
  return read && { base: plainBase(item!, read.base), ilvl: read.ilvl, lines: read.sections.filter(({ kind }) => PARTS.includes(kind)).flatMap(({ lines }) => lines) };
}
const plainBase = (item: Json, fallback: string) => (typeof item.baseType === "string" && item.baseType) || fallback;
const leftAt = ({ at, hours }: Outcome) => at + hours * HOUR;
const lastGone = (seen: Outcome[]) => seen.filter(({ gone, item }) => gone && item?.lines.length).sort((a, b) => leftAt(b) - leftAt(a)).slice(0, EXAMPLES);

// ---- What to do next

export type Step = { look: Sample; ids: string[] } | { sample: string } | undefined;
export function nextStep({ samples, outcomes }: DemandData, now: number): Step {
  const dueAt = ({ at, looks }: Sample) => at + LOOKS[looks]!;
  const due = samples.filter((one) => now >= dueAt(one)).sort((a, b) => dueAt(a) - dueAt(b))[0];
  if (due) return { look: due, ids: due.todo.slice(0, AT_ONCE) };
  const last = (kind: string) => Math.max(0, ...[...samples, ...outcomes].filter((one) => one.kind === kind).map(({ at }) => at));
  const kind = KINDS.map((id) => ({ id, at: last(id) })).filter(({ at }) => now - at >= SAMPLE_EVERY).sort((a, b) => a.at - b.at)[0];
  return kind && { sample: kind.id };
}

/** After a look at `ids` of its offers. */
export function looked(data: DemandData, sample: Sample, ids: string[], found: Record<string, Outcome>, now: number): DemandData {
  const others = data.samples.filter((one) => one !== sample);
  const after: Sample = { ...sample, seen: { ...sample.seen, ...found }, todo: sample.todo.filter((id) => !ids.includes(id)) };
  if (after.todo.length) return { ...data, samples: [...others, after] };
  after.looks++;
  after.todo = Object.keys(after.seen).filter((id) => !after.seen[id]!.gone);
  if (after.looks < LOOKS.length && after.todo.length) return { ...data, samples: [...others, after] };
  return { ...data, samples: others, outcomes: recent([...data.outcomes, ...Object.values(after.seen)], now) };
}
function recent(outcomes: Outcome[], now: number): Outcome[] {
  return KINDS.flatMap((kind) => {
    const kept = outcomes.filter((one) => one.kind === kind && now - one.at < KEPT_FOR).slice(-KEPT);
    const shown = new Set(lastGone(kept));
    return kept.map((one) => (one.item && !shown.has(one) ? { ...one, item: undefined } : one));
  });
}
/** Without what is too old to tell of today. */
export const stillGood = (data: DemandData, now: number): DemandData => ({
  ...data, samples: data.samples.filter(({ at }) => now - at < KEPT_FOR), outcomes: recent(data.outcomes, now),
});

/** When offers are looked at again: undefined with none followed. */
export function nextLook({ samples }: DemandData): number | undefined {
  return samples.length ? Math.min(...samples.map(({ at, looks }) => at + LOOKS[looks]!)) : undefined;
}

// ---- What it says

export interface WantedStat { stat: string; /** Of those gone, and of those still there, the share that has it. */ gone: number; left: number }
export interface Demand {
  kind: string;
  /** Offers looked at, and those of them gone. */
  of: number;
  gone: number;
  /** Of those on sale, the share that leaves in SPAN hours. */
  share: number;
  /** The least it can be, being so few: what the order goes by. */
  sure: number;
  /** In Exalted Orbs, the middle one of those gone. */
  price?: number;
  wanted: WantedStat[];
  /** The last gone, the latest first. */
  examples: Outcome[];
}
export const SPAN = 6;
const middle = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];
/** Of a count left to chance, what it surely is, 9 times in 10 (Wilson and Hilferty). */
export const atLeast = (count: number) => (count ? count * Math.max(0, 1 - 1 / (9 * count) - 1.28 / (3 * Math.sqrt(count))) ** 3 : 0);
/** `count` gone while offers were on sale for `hours` in all. */
const leaving = (count: number, hours: number) => 1 - Math.exp((-count / Math.max(hours, 0.1)) * SPAN);
function wantedStats(gone: { stats: string[] }[], left: { stats: string[] }[]): WantedStat[] {
  // Of five that went, some modifier is always in four.
  if (gone.length < ENOUGH) return [];
  const share = (of: { stats: string[] }[], stat: string) => (of.length ? of.filter(({ stats }) => stats.includes(stat)).length / of.length : 0);
  return [...new Set(gone.flatMap(({ stats }) => stats))]
    .filter((stat) => gone.filter(({ stats }) => stats.includes(stat)).length >= 3)
    .map((stat) => ({ stat, gone: share(gone, stat), left: share(left, stat) }))
    .filter((one) => {
      // Among so many modifiers, some differ by chance alone.
      const all = (one.gone * gone.length + one.left * left.length) / (gone.length + left.length);
      return one.gone - one.left > 2 * Math.sqrt(all * (1 - all) * (1 / gone.length + 1 / Math.max(1, left.length)));
    })
    .sort((a, b) => b.gone - b.left - (a.gone - a.left) || b.gone - a.gone)
    .slice(0, 4);
}
/** The most wanted first; the kinds with nothing known yet aren't there. */
export function demandOf({ samples, outcomes }: DemandData): Demand[] {
  const all = [...outcomes, ...samples.flatMap(({ seen }) => Object.values(seen))];
  return KINDS.flatMap((kind) => {
    const seen = all.filter((one) => one.kind === kind);
    if (!seen.length) return [];
    const gone = seen.filter((one) => one.gone), left = seen.filter((one) => !one.gone);
    const hours = seen.reduce((sum, one) => sum + one.hours, 0);
    return [{
      kind, of: seen.length, gone: gone.length, share: leaving(gone.length, hours), sure: leaving(atLeast(gone.length), hours),
      price: middle(gone.map(({ price }) => price)), wanted: wantedStats(gone, left), examples: lastGone(gone),
    }];
  }).sort((a, b) => b.sure - a.sure || b.of - a.of);
}
