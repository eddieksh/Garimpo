// The price check's list, on the model of Exiled Exchange 2 (docs/EE2-LICENSE.txt): each thing the
// item has is asked for once. What the trade site adds up (defences, DPS, life, resistances) is one
// row, its modifiers are kept apart; what hardly changes a price is hidden, with the reason.
import type { TradeOptions } from "./search-options";
import type { TradeRow, TradeRows } from "./trade-rows";

const say = (text: string) => text;

export interface StatLine {
  row: TradeRow;
  /** main: in the list. hidden: only when asked, with the reason. part: already counted in another row. */
  place: "main" | "hidden" | "part";
  why?: string;
  /** Ticked at first. */
  tick: boolean;
}

/** Items that are worth something as that base only: another tier or another flask is another item. */
const OWN_BASE = /^(?:map\.|flask\.)/;
export const needsOwnBase = (found: TradeRows): boolean => found.resolved && OWN_BASE.test(found.category ?? "");

/** Weapons bought for their physical damage. */
const PHYSICAL = /^weapon\.(?:one|two)(?:axe|sword|mace)$|^weapon\.(?:bow|warstaff|crossbow|spear|flail|trap|talisman)$/;
const ELEMENTAL_SHARE = 0.15;
const PHYSICAL_SHARE = 0.67;
/** A granted skill under this level adds nothing to the price. */
const GOOD_SKILL_LEVEL = 19;
/** A unique with more rolled values than this is searched by its name: all of them at once would find nothing. */
const FEW_ROLLS = 3;
/** Enough stats to place an item: each one more leaves fewer offers, and dearer ones. */
const ENOUGH = 4;

const MOVEMENT_SPEED = /^explicit\.stat_2250533757$/;
const ALWAYS_ASKED = /^pseudo\.pseudo_total_(?:life|elemental_resistance|(?:fire|cold|lightning|chaos)_resistance)$/;
const ATTRIBUTE = /^pseudo\.pseudo_total_(?:strength|dexterity|intelligence)$/;

const isAffix = (r: TradeRow) => r.group === "prefix" || r.group === "suffix";
const isRolled = (r: TradeRow) => (r.group === "unique" || r.group === "implicit") && !!r.range && r.range[0] !== r.range[1];

/** The tiers ticked: T`tickTierMin` to T`tickTier`. */
const goodTier = (r: TradeRow, o: TradeOptions) =>
  r.tier !== undefined && r.tier >= Math.min(o.tickTierMin ?? 1, o.tickTier) && r.tier <= o.tickTier;

/** The item's rows in the order shown, each with its place and whether it is ticked at first. */
export function statLines(found: TradeRows, options: TradeOptions): StatLine[] {
  const byKey = new Map(found.rows.map((r) => [r.key, r]));
  const partsOf = (r: TradeRow) => (r.parts ?? []).map((k) => byKey.get(k)).filter((p): p is TradeRow => !!p);
  const value = (id: string) => byKey.get(`w-${id}`)?.value ?? 0;
  const total = value("dps");
  const main = (row: TradeRow, tick = false): StatLine => ({ row, place: "main", tick });
  const hidden = (row: TradeRow, why: string): StatLine => ({ row, place: "hidden", why, tick: false });
  const part = (row: TradeRow): StatLine => ({ row, place: "part", tick: false });

  function weapon(r: TradeRow): StatLine {
    // Only one kind of damage: its own row says it all.
    if (r.target.id === "dps") return value("edps") && value("pdps") ? main(r, true) : part(r);
    if (r.target.id === "edps") return r.value / total < ELEMENTAL_SHARE ? hidden(r, say("Elemental damage is not this weapon's main damage.")) : main(r, true);
    if (r.value / total < PHYSICAL_SHARE) return hidden(r, say("Physical damage is not this weapon's main damage."));
    return main(r, !value("edps") || PHYSICAL.test(found.category ?? ""));
  }
  const inOwnValues = (r: TradeRow) => !!r.partOf?.some((k) => k.startsWith("w-") || k.startsWith("d-"));

  function unique(r: TradeRow): StatLine {
    if (r.group === "weapon" || r.group === "defence") {
      if (!partsOf(r).some(isRolled)) return hidden(r, say("The same on every copy of this unique."));
      return r.group === "weapon" ? weapon(r) : main(r, true);
    }
    // Its lines are what players compare: the totals would say the same twice.
    if (r.group === "total" || inOwnValues(r)) return part(r);
    if (r.group === "rune") return hidden(r, say("Runes can be replaced: they add little to the price."));
    if (r.group === "skill") return hidden(r, say("The same on every copy of this unique."));
    return isRolled(r) ? main(r, true) : hidden(r, say("The same on every copy of this unique."));
  }

  function gear(r: TradeRow): StatLine {
    if (r.group === "weapon") return weapon(r);
    if (r.group === "defence") return main(r, true);
    if (r.partOf?.length) return part(r);
    if (r.group === "total") {
      const parts = partsOf(r);
      if (parts.length && parts.every((p) => p.group === "rune")) return hidden(r, say("Runes can be replaced: they add little to the price."));
      return main(r, ALWAYS_ASKED.test(r.target.id) || (!ATTRIBUTE.test(r.target.id) && parts.some((p) => isAffix(p) && goodTier(p, options))));
    }
    if (r.group === "rune") return hidden(r, say("Runes can be replaced: they add little to the price."));
    if (r.group === "skill") {
      if (r.target.id.includes("|")) return hidden(r, say("The buyer will likely change the anointment."));
      return r.value < GOOD_SKILL_LEVEL ? hidden(r, say("A granted skill under level 19 rarely adds to the price.")) : main(r, true);
    }
    if (r.minor) return hidden(r, say("This modifier rarely adds to the price."));
    return main(r, isAffix(r) && (goodTier(r, options) || MOVEMENT_SPEED.test(r.target.id)));
  }

  const lines = found.rows.map(found.unique ? unique : gear);
  const listed = lines.filter((l) => l.place === "main");
  const category = found.category ?? "";
  if (found.unique) {
    const ticks = options.uniqueTicks ?? "rolled";
    const few = listed.length <= FEW_ROLLS || category.startsWith("sanctum.");
    for (const l of lines) {
      if (ticks === "all") l.tick = l.place === "main" || (l.place === "hidden" && (l.row.group === "unique" || l.row.group === "implicit"));
      else if (l.place === "main") l.tick = ticks === "rolled" && few;
    }
  } else if (category === "map.waystone") {
    // A waystone's modifiers have next to no value: its tier does.
    for (const l of lines) l.tick = false;
  } else if (/^(?:map\.tablet|sanctum\.relic|flask\.charm)$/.test(category)) {
    for (const l of listed) l.tick = true;
  } else {
    // What every buyer looks at first; the other good modifiers, best tier first, only up to ENOUGH.
    const extra = (l: StatLine) => isAffix(l.row) ? !MOVEMENT_SPEED.test(l.row.target.id) : l.row.group === "total" && !ALWAYS_ASKED.test(l.row.target.id);
    const best = (l: StatLine) => Math.min(...(isAffix(l.row) ? [l.row] : partsOf(l.row)).map((r) => r.tier ?? 99));
    const ticked = lines.filter((l) => l.tick);
    const extras = ticked.filter(extra).sort((a, b) => best(a) - best(b));
    for (const l of extras.slice(Math.max(0, ENOUGH - (ticked.length - extras.length)))) l.tick = false;
  }
  if (!found.unique && !category.startsWith("map.") && !lines.some((l) => l.tick)) {
    // Nothing stands out: the item's best tiers, else every modifier.
    const direct = (l: StatLine) => (isAffix(l.row) ? [l.row] : partsOf(l.row).filter(isAffix));
    const affixes = listed.filter((l) => direct(l).length);
    const tiers = [...new Set(affixes.flatMap(direct).map((r) => r.tier).filter((n): n is number => !!n))].sort((a, b) => a - b);
    const best = tiers.slice(0, Math.max(0, options.bestTiers));
    for (const l of affixes) l.tick = !tiers.length || direct(l).some((r) => r.tier !== undefined && best.includes(r.tier));
  }
  if (options.startTicks === "all") for (const l of listed) l.tick = true;
  if (options.startTicks === "none") for (const l of lines) l.tick = false;

  // As on the trade site's own panels: what the item is, what it adds up to, then its modifiers.
  const order = (l: StatLine) => {
    const w = ["dps", "edps", "pdps"].indexOf(l.row.target.id);
    if (l.row.group === "weapon") return w;
    if (l.row.group === "defence") return 3;
    if (l.row.group === "total") return ALWAYS_ASKED.test(l.row.target.id) ? 4 : ATTRIBUTE.test(l.row.target.id) ? 7 : 6;
    if (MOVEMENT_SPEED.test(l.row.target.id)) return 5;
    return l.row.group === "implicit" ? 9 : l.row.group === "skill" ? 10 : l.row.group === "rune" ? 11 : 8;
  };
  return lines.map((l, i) => ({ l, i })).sort((a, b) => order(a.l) - order(b.l) || a.i - b.i).map(({ l }) => l);
}

/** Two sockets on these, one on the rest: more is an exceptional item. */
const TWO_SOCKETS = /^(?:armour\.chest|weapon\.(?:two\w+|staff|warstaff|bow|crossbow|talisman))$/;
export const normalSockets = (category: string | undefined): number => (TWO_SOCKETS.test(category ?? "") ? 2 : 1);

/** The item level above which nothing more can roll. */
export const BEST_ITEM_LEVEL = 82;
