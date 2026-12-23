// One step: what a method does to the item. Where the game rolls, the user says what came out, since only
// they know; no result or chance is made up. Where the results aren't all known, it says so and goes no
// further.
//
// A step is a string of questions (CraftStage). Each has the `next` one behind its answer, down to "done".

import { affixLimit, isDesecrated, type CopiedItem } from "../item/item";
import { currentModTiers, type ModFamily, type ModTier } from "../item/pools";
import type { AffixKind, EssenceDef } from "../data/game-data";
import { craftContext, familiesClash, modFamilies, type CraftContext, type SimulatedMod } from "./craft-item";
import type { CraftLog, CraftState, CraftStep } from "./craft-session";
import type { CurrencyId, Grade } from "./currencies";
import { applyCurrency, filterByLevel, type CurrencyOutcome } from "./currency-rules";
import { emotionMaterials, instilledLimit, instilledLine, instilledOn, type InstilPassive } from "./instilling";
import type { MethodStatus } from "./method-status";
import { anvilRecipes, methodOmens, type CraftMethod, type ModSide } from "./methods";
import { maximumQuality, utilityData } from "./utility-crafting";

export type CraftStage =
  | MarkStage
  | FamilyStage
  | { type: "text"; title: string; options: { text: string; mod?: boolean; side?: ModSide }[]; next: (choice: number) => CraftStage }
  | { type: "instil"; next: (passive: InstilPassive) => CraftStage }
  | { type: "number"; title: string; min: number; max: number; mayCorrupt?: boolean; next: (value: number, corrupted: boolean) => CraftStage }
  | { type: "confirm"; log?: CraftLog[]; next: () => CraftStage }
  | { type: "blocked"; reason: string }
  | { type: "done"; state: CraftState; log: CraftLog[]; materials: CraftStep["materials"] };

/** Clicked on the item itself, where every prefix and suffix is shown: `blocked` says why one can't be. */
interface MarkStage {
  type: "mods";
  title: string;
  /** Written on what is clicked. */
  mark: string;
  removes: boolean;
  multiple?: boolean;
  /** The game chooses, not the user. */
  random: boolean;
  options: Option[];
  chance?: number;
  /** In the place of what the rules say, when not all of what they count can go. */
  removal?: { text: string; vars?: Record<string, number> };
  next: (places: number[]) => CraftStage;
}
interface FamilyStage {
  type: "family";
  title: string;
  vars?: Record<string, number>;
  prefixes: ModFamily[];
  suffixes: ModFamily[];
  /** The weights tell how likely each is. */
  weighted: boolean;
  next: (family: ModFamily, tier: ModTier) => CraftStage;
}
interface Option { index: number; blocked?: string }

/** Tells src/i18n/i18n-sources.test.ts that this text goes through t(). */
const say = (text: string) => text;
const blocked = (reason: string): CraftStage => ({ type: "blocked", reason });

const NOT_KNOWN = say("Garimpo doesn't know every possible result of this method, so the simulated item can't continue from it.");
const NOT_SAID = say("This depends on something the copied item doesn't say. Fill in the assumptions under the method to simulate it.");
const ADDED = say("Added");
const TO_REMOVE = say("To be removed");
const WHICH = say("Which modifier was added?");
const AT_THE_WELL = say("Which modifier did you pick at the Well of Souls?");
/** Also shown before the passive is chosen. */
export const INSTIL_REPLACES = say("Deduced, not confirmed: an item has one instilled passive skill unless it says it can have more, so the new one takes the place of the old one here. Garimpo found no official text stating it.");

// ---- Modifiers

const isAffix = ({ kind }: SimulatedMod) => kind === "prefix" || kind === "suffix";
const isFractured = ({ qualifier }: SimulatedMod) => !!qualifier?.includes("Fractured");
const onOneLine = (lines: string | string[]) => (typeof lines === "string" ? lines.split("\n") : lines).join(" / ");
/** Not full on this side. */
const hasRoom = (item: CopiedItem, side: AffixKind) => item.mods.filter(({ kind }) => kind === side).length < affixLimit(item);
const less = (item: CopiedItem, places: number[]): CopiedItem => ({ ...item, mods: item.mods.filter((_, place) => !places.includes(place)) });
const plus = (item: CopiedItem, mod: SimulatedMod): CopiedItem => ({ ...item, mods: [...item.mods, mod] });
const rolled = (family: ModFamily, tier: ModTier, qualifier?: string): SimulatedMod => ({
  kind: family.kind as AffixKind, name: tier.name || undefined, tier: tier.tier, lines: tier.text.split("\n"), tags: [], qualifier, family: family.type, change: ADDED,
});
/** One that was added in this session is still called so. */
const altered = (mod: SimulatedMod, change: string, to: Partial<SimulatedMod>): SimulatedMod => ({ ...mod, ...to, change: mod.change === ADDED ? ADDED : change });

/** "+36(33-41) to maximum Life" → "+(33-41) to maximum Life" */
export const unrolled = (line: string) => line.replace(/-?[\d.]+(\(-?[\d.]+--?[\d.]+\))/g, "$1");

export function activeOmens(method: CraftMethod, { itemClass, currency }: CraftContext): string[] {
  return methodOmens(method, itemClass).map(({ name }) => name).filter((name) => currency.omens?.includes(name));
}

type More = Partial<Omit<CraftState, "item" | "notes">> & { notes?: string[]; materials?: CraftStep["materials"] };

/** What all the steps are made of. */
class Step {
  readonly item: CopiedItem;
  readonly omens: string[];
  constructor(readonly method: CraftMethod, readonly status: MethodStatus, readonly context: CraftContext, readonly state: CraftState) {
    this.item = context.item;
    this.omens = activeOmens(method, context);
  }
  get outcome(): CurrencyOutcome {
    return this.status.outcome!;
  }
  /** By its name without "Omen of ". Those not offered any more count too. */
  omen(short: string) {
    return !!this.context.currency.omens?.includes(`Omen of ${short}`);
  }
  /** What the rules say of another item, or of this one a moment later. */
  about(item: CopiedItem) {
    return craftContext(item, this.context.data, this.context.currency.omens, this.state.assumptions);
  }
  again(item: CopiedItem, currency: CurrencyId, grade: Grade): CurrencyOutcome | undefined {
    const { possible, currency: context } = this.about(item);
    return possible && applyCurrency(item, possible, currency, grade, context);
  }

  materials(count = 1): CraftStep["materials"] {
    const own = this.status.preview?.materials ?? (count ? [{ name: this.method.name, count }] : []);
    return [...own, ...this.omens.map((name) => ({ name, count: 1 }))];
  }
  done(item: CopiedItem, log: CraftLog[], { notes = [], materials = this.materials(), ...more }: More = {}): CraftStage {
    return { type: "done", log, materials, state: { ...this.state, ...more, item, notes: [...new Set([...this.state.notes, ...notes])] } };
  }

  /** Another rarity. A Magic item's name is mixed with that of its base; a Rare one has the base alone. */
  as(rarity: "Magic" | "Rare"): CopiedItem {
    const { item, context } = this;
    if (item.rarity === "Magic") return { ...item, rarity, baseType: context.baseName ?? item.baseType };
    // A Normal item has no modifier for its copy to tell the sides of; the simulated ones have theirs.
    return { ...item, rarity, isAdvancedCopy: item.rarity === "Normal" || item.isAdvancedCopy };
  }

  which(title: string, from: { prefixes?: ModFamily[] | null; suffixes?: ModFamily[] | null }, next: FamilyStage["next"], more: Partial<FamilyStage> = {}): CraftStage {
    const [prefixes, suffixes] = [from.prefixes ?? [], from.suffixes ?? []];
    if (!prefixes.length && !suffixes.length) return blocked(say("No modifier in Garimpo's data can be added here."));
    return { type: "family", title, prefixes, suffixes, weighted: true, ...more, next };
  }
  /** Any that has room, or only on one side. */
  whichRandom(item: CopiedItem, title: string, minLevel: number, next: FamilyStage["next"], more: { only?: AffixKind; vars?: Record<string, number> } = {}): CraftStage {
    const { possible } = this.about(item);
    const on = (side: AffixKind, families: ModFamily[] = []) => ((more.only ?? side) === side && hasRoom(item, side) ? filterByLevel(families, minLevel) : []);
    return this.which(title, { prefixes: on("prefix", possible?.prefixes), suffixes: on("suffix", possible?.suffixes) }, next, { vars: more.vars });
  }

  /** `open`: those that can be, and those a closer look refuses. */
  mark(open: Option[], stage: Pick<MarkStage, "title" | "mark" | "removes"> & Partial<MarkStage>, next: MarkStage["next"]): CraftStage {
    const free = open.filter((option) => !option.blocked).map(({ index }) => index);
    if (!free.length) return blocked(open[0]?.blocked ?? NOT_KNOWN);
    const all = free.length === open.length;
    const options = this.item.mods.flatMap((mod, index) => (isAffix(mod) ? [open.find((option) => option.index === index) ?? { index, blocked: this.whyNot(mod) }] : []));
    return {
      type: "mods",
      ...stage,
      options,
      random: !!stage.random && free.length > 1,
      chance: all ? stage.chance : undefined,
      removal: all || !stage.removes ? undefined
        : free.length === 1 ? { text: say("Removes the modifier outlined on the item: removing another one leaves no valid result.") }
        : { text: say("Removes one of the {n} modifiers outlined on the item: removing another one leaves no valid result. The chances in this case aren't established, so none is shown."), vars: { n: free.length } },
      next: (clicked) => {
        const places = [...new Set(clicked)].sort((a, b) => a - b);
        const right = places.length > 0 && (stage.multiple || places.length === 1) && places.every((place) => free.includes(place));
        if (!right) return blocked(say("Mark the modifier on the item first."));
        return stage.removes ? inTheirPlace(next(places), this.item, places) : next(places);
      },
    };
  }
  /** `next` is tried for each first: one whose going leads nowhere can't be the one. */
  loses(outcome: CurrencyOutcome, next: (item: CopiedItem, lost: number) => CraftStage, stage: Partial<MarkStage> = {}): CraftStage {
    const without = (place: number) => next(less(this.item, [place]), place);
    const open = (outcome.removable ?? []).map((index): Option => {
      const then = without(index);
      return { index, blocked: then.type === "blocked" ? then.reason : undefined };
    });
    return this.mark(open, { title: say("Click the modifier to remove"), mark: TO_REMOVE, removes: true, random: true, chance: outcome.removeChance, ...stage }, ([place]) => without(place!));
  }
  private whyNot(mod: SimulatedMod): string {
    const { engine } = this.method;
    if (isFractured(mod)) return say("Fractured: it can't be changed.");
    if (engine.by === "currency") {
      if (engine.currency === "fracture") return say("A Desecrated modifier can't be fractured.");
      if (engine.grade === "bloodmark") return say("Only a suffix can take a Bloodmark.");
    }
    if (this.omen("Light")) return say("The active omen only removes a Desecrated modifier.");
    if (mod.kind === "suffix" && this.omens.some((name) => name.includes("Sinistral"))) return say("The active omen only removes a prefix.");
    if (mod.kind === "prefix" && this.omens.some((name) => name.includes("Dextral"))) return say("The active omen only removes a suffix.");
    if (this.omen("Whittling")) return say("The active omen removes the lowest level modifier.");
    return say("This method can't change this modifier.");
  }
  lost(place: number): CraftLog {
    return { text: say("Removed: {mod}"), mod: onOneLine(this.item.mods[place]!.lines) };
  }
}
const got = (tier: ModTier, text = say("Added: {mod}")): CraftLog => ({ text, mod: onOneLine(tier.text) });

/** What is new was added last: shown where what is gone was, the rest of the item doesn't move. */
function inTheirPlace(stage: CraftStage, before: CopiedItem, gone: number[]): CraftStage {
  if (stage.type === "family") return { ...stage, next: (family: ModFamily, tier: ModTier) => inTheirPlace(stage.next(family, tier), before, gone) };
  if (stage.type !== "done") return stage;
  const { item } = stage.state;
  const added = item.mods.slice(before.mods.length - gone.length);
  const mods = before.mods.flatMap((mod, place) => (gone.includes(place) ? added.splice(0, 1) : [mod]));
  return { ...stage, state: { ...stage.state, item: { ...item, mods: [...mods, ...added] } } };
}

// ---- The methods

export function startCraft(method: CraftMethod, status: MethodStatus, context: CraftContext, state: CraftState): CraftStage {
  const step = new Step(method, status, context, state);
  const { engine } = method;
  if (state.stopped) return blocked(state.stopped);
  if (status.state === "no" || status.state === "info") return blocked(status.reason ?? NOT_KNOWN);
  if (engine.by === "instilling") return instil(step);
  if (engine.by === "utility" || engine.by === "runeforging") return useUtility(step);
  if (context.unsure) return blocked(context.unsure);
  if (!status.outcome) return blocked(NOT_KNOWN);
  if (engine.by === "guaranteed") return useGuaranteed(step, engine.essence);
  return engine.by === "currency" ? (CURRENCIES[engine.currency]?.(step, engine.grade) ?? blocked(NOT_KNOWN)) : blocked(NOT_KNOWN);
}

const CURRENCIES: Partial<Record<CurrencyId, (step: Step, grade: Grade) => CraftStage>> = {
  transmute: (step) => addOne(step, step.as("Magic")),
  aug: (step) => addOne(step, step.item),
  regal: (step) => addOne(step, step.as("Rare")),
  exalted: exalt,
  alch: alchemy,
  chaos: (step) => step.loses(step.outcome, (item, place) =>
    step.whichRandom(item, WHICH, step.outcome.minLevel, (family, tier) => step.done(plus(item, rolled(family, tier)), [step.lost(place), got(tier)]))),
  annul: (step) => step.loses(step.outcome, (item, place) => step.done(item, [step.lost(place)])),
  fracture(step) {
    const open = (step.outcome.fracturable ?? []).map((index) => ({ index }));
    const stage = { title: say("Click the modifier that gets fractured"), mark: say("To be fractured"), removes: false, random: true, chance: step.outcome.fractureChance };
    return step.mark(open, stage, ([place]) => {
      const { item } = step;
      const mods = item.mods.map((mod, i) => (i === place ? altered(mod, say("Fractured in a step"), { qualifier: `${mod.qualifier ?? ""} Fractured`.trim() }) : mod));
      return step.done({ ...item, mods }, [{ text: say("Fractured: {mod}"), mod: onOneLine(item.mods[place!]!.lines) }]);
    });
  },
  divine,
  vaal(step) {
    const { item } = step;
    const enchants = (step.outcome.enchants ?? []).flatMap(({ tiers }) => tiers.map(({ text }) => text));
    const nothing = say("Corrupted, with no other change");
    return {
      type: "text",
      title: say("What did the Vaal Orb do? Its other results aren't in Garimpo's data."),
      options: [{ text: nothing }, ...enchants.map((text) => ({ text, mod: true }))],
      next(choice) {
        const enchant = enchants[choice - 1];
        if (enchant === undefined) return step.done({ ...item, corrupted: true }, [{ text: nothing }]);
        return step.done({ ...item, corrupted: true, enchants: [...item.enchants, enchant] }, [{ text: say("Corrupted, enchantment added: {mod}"), mod: onOneLine(enchant) }]);
      },
    };
  },
  desecrate,
  reforge,
  whetstone: polish,
  scrap: polish,
  etcher: polish,
  bauble: polish,
};

function addOne(step: Step, item: CopiedItem): CraftStage {
  return step.which(WHICH, step.outcome, (family, tier) => step.done(plus(item, rolled(family, tier)), [got(tier)]));
}

function exalt(step: Step, grade: Grade): CraftStage {
  const catalysed = step.omen("Catalysing Exaltation");
  // How much the quality favours its own kind isn't known.
  const weights = { weighted: !catalysed };
  const item = catalysed ? { ...step.item, quality: undefined, qualityType: undefined } : step.item;
  const log = catalysed && step.item.quality ? [{ text: say("The catalyst quality is consumed.") }] : [];
  return step.which(WHICH, step.outcome, (family, tier) => {
    const one = plus(item, rolled(family, tier));
    const second = step.omen("Greater Exaltation") ? step.again(one, "exalted", grade) : undefined;
    if (!second || second.error) return step.done(one, [...log, got(tier)]);
    return step.which(say("Which modifier did the omen add as well?"), second, (other, otherTier) =>
      step.done(plus(one, rolled(other, otherTier)), [...log, got(tier), got(otherTier)]), weights);
  }, weights);
}

function alchemy(step: Step): CraftStage {
  const { mods } = step.item;
  if (mods.some(isFractured)) return blocked(NOT_KNOWN);
  const add = (item: CopiedItem, n: number, log: CraftLog[]): CraftStage => {
    if (n > 4) return step.done(item, log);
    return step.whichRandom(item, say("Modifier {n} of 4: which one was added?"), 0, (family, tier) => add(plus(item, rolled(family, tier)), n + 1, [...log, got(tier)]), { vars: { n } });
  };
  return add({ ...step.as("Rare"), mods: mods.filter((mod) => !isAffix(mod)) }, 1, mods.flatMap((mod, place) => (isAffix(mod) ? [step.lost(place)] : [])));
}

function divine(step: Step): CraftStage {
  const { item } = step;
  const implicits = step.omen("the Blessed");
  const sanctifies = !implicits && step.omen("Sanctification") && item.rarity === "Rare";
  const mods = item.mods.map((mod) => {
    const lines = mod.lines.map(unrolled);
    // Without a range, there is nothing to roll.
    const rolls = (!implicits || mod.kind === "implicit") && lines.join() !== mod.lines.join();
    return rolls ? altered(mod, say("Rerolled"), { lines }) : mod;
  });
  const text = sanctifies ? say("Values rerolled, item Sanctified.") : implicits ? say("Implicit values rerolled.") : say("Values rerolled.");
  const notes = [say("Rerolled values are shown as their range: the new values can't be known.")];
  if (sanctifies) notes.push(say("Values after Sanctification aren't modelled: they may not follow the ranges shown."));
  return { type: "confirm", next: () => step.done({ ...item, mods, sanctified: sanctifies || item.sanctified }, [{ text }], { notes }) };
}

function desecrate(step: Step, grade: Grade): CraftStage {
  const { item, outcome } = step;
  if (step.omen("Putrefaction")) return blocked(say("Omen of Putrefaction: how many Unrevealed modifiers it leaves isn't known, so the simulated item can't continue from it."));
  const reveal = (on: CopiedItem, from: CurrencyOutcome, text: string, log: CraftLog[], more?: More) =>
    step.which(AT_THE_WELL, from, (family, tier) => step.done(plus(on, rolled(family, tier, "Desecrated")), [...log, got(tier, text)], more), { weighted: false });
  const waiting = item.mods.findIndex(isDesecrated);
  // Its bone was spent before.
  if (waiting >= 0) return reveal(less(item, [waiting]), outcome, say("Revealed: {mod}"), [], { materials: step.materials(0) });
  const text = say("Desecrated: {mod}");
  if (!outcome.removable) return reveal(item, outcome, text, []);
  return step.loses(outcome, (left, place) => {
    const then = step.again(left, "desecrate", grade);
    return !then || then.error ? blocked(then?.error ?? NOT_KNOWN) : reveal(left, then, text, [step.lost(place)]);
  });
}

function reforge(step: Step, grade: Grade): CraftStage {
  if (grade === "upgrading") return upgrade(step);
  const { item, outcome } = step;
  const marked = (place: number): CraftLog => ({ text: say("Marked: {mod}"), mod: onOneLine(item.mods[place]!.lines) });
  if (grade === "bloodmark") {
    return step.loses(outcome, (left, place) => {
      const suffixes = step.about(left).currency.bloodforged?.suffixes;
      return step.which(say("Which Bloodforged modifier did the Reforging Bench give?"), { suffixes }, (family, tier) =>
        step.done(plus(left, rolled(family, tier, "Fractured")), [marked(place), got(tier)]), { weighted: false });
    }, { title: say("Click the suffix to remove: the Bloodmark takes its place"), random: false });
  }
  const open = (outcome.removable ?? []).map((index) => ({ index }));
  return step.mark(open, { title: say("Click each modifier to remove: one material for each"), mark: TO_REMOVE, removes: true, multiple: true }, (places) => {
    const reveal = (on: CopiedItem, n: number, log: CraftLog[]): CraftStage => {
      const place = places[n];
      if (place === undefined) return step.done(on, log, { materials: step.materials(places.length) });
      return step.whichRandom(on, say("Mark {n}: which modifier did the Reforging Bench give?"), outcome.minLevel, (family, tier) =>
        reveal(plus(on, rolled(family, tier, "Fractured")), n + 1, [...log, got(tier)]), { vars: { n: n + 1 }, only: item.mods[place]!.kind as AffixKind });
    };
    return reveal(less(item, places), 0, places.map(marked));
  });
}

/** Sanguar: the same modifier, one tier better. */
function upgrade(step: Step): CraftStage {
  const { item } = step;
  const tiers = currentModTiers(item, step.context.data);
  const now = (place: number) => tiers[place]?.findIndex(({ name }) => name === item.mods[place]!.name) ?? -1;
  const open = item.mods.flatMap((mod, index): Option[] => {
    if (!isAffix(mod) || isFractured(mod)) return [];
    const at = now(index);
    return [{ index, blocked: at > 0 ? undefined : at === 0 ? say("Already at its best tier.") : say("Its tiers aren't in Garimpo's data.") }];
  });
  return step.mark(open, { title: say("Click the modifier to upgrade by one tier"), mark: say("To be upgraded"), removes: false }, ([place]) => {
    const better = tiers[place!]![now(place!) - 1]!;
    const mods = item.mods.map((mod, i) => (i === place ? altered(mod, say("Upgraded"), { name: better.name, tier: better.tier, lines: better.text.split("\n") }) : mod));
    const log = { text: say("Upgraded by one tier: {mod}"), mod: `${onOneLine(item.mods[place!]!.lines)} → ${onOneLine(better.text)}` };
    return step.done({ ...item, mods }, [log], { notes: [say("Whether an upgraded modifier also becomes Fractured isn't established: the next steps assume it doesn't.")] });
  });
}

function polish(step: Step): CraftStage {
  return toQuality(step, (step.item.quality ?? 0) + 1, 20);
}
function toQuality(step: Step, min: number, max: number, { type, mayCorrupt }: { type?: string; mayCorrupt?: boolean } = {}): CraftStage {
  const { item } = step;
  return {
    type: "number", title: say("Quality after this use, in %"), min, max, mayCorrupt,
    next(value, corrupted) {
      const quality = Math.max(min, Math.min(max, Math.round(value)));
      const corrupts = !!mayCorrupt && corrupted;
      const log = [qualityLog(item, quality), ...(corrupts ? [{ text: say("The item became Corrupted.") }] : [])];
      const notes = [say("Modifier values aren't recalculated for the new quality.")];
      return step.done({ ...item, quality, qualityType: type ?? item.qualityType, corrupted: item.corrupted || corrupts }, log, { notes });
    },
  };
}
const qualityLog = ({ quality: from = 0 }: CopiedItem, to: number): CraftLog => ({ text: say("Quality: {from}% → {to}%"), vars: { from, to } });

/** Essences, alloys and emotions: what they give is known beforehand. */
function useGuaranteed(step: Step, essence: EssenceDef): CraftStage {
  const { item, context, outcome } = step;
  if (!outcome.essences) return blocked(outcome.info ?? NOT_KNOWN);
  const { itemClass = "", possible, data } = context;
  type Target = EssenceDef["targets"][number];
  const targets = essence.targets.filter(({ classes, bases }) => classes.includes(itemClass) && (bases?.includes(possible?.baseName ?? "") ?? true));
  // "… with a guaranteed Crafted Modifier"
  const qualifier = ["Fractured", "Crafted"].filter((word) => new RegExp(`guaranteed.*\\b${word}\\b`, "s").test(essence.effect)).join(" ") || undefined;

  const give = (on: CopiedItem, { kind, type, text }: Target, lost?: number): CraftStage => {
    const gone = lost === undefined ? undefined : item.mods[lost]!.kind;
    if (kind && !hasRoom(on, kind)) {
      return blocked(!gone || gone === kind ? say("The guaranteed modifier would have no free slot.")
        : kind === "suffix" ? say("The result is a suffix and the suffixes are full: removing a prefix makes no room for it.")
        : say("The result is a prefix and the prefixes are full: removing a suffix makes no room for it."));
    }
    if (type && modFamilies(on, data).some((family) => family && familiesClash(family, type, data)))
      return blocked(gone ? say("Another modifier of the same family as the result would stay on the item.") : say("The item already has a modifier of the guaranteed one's family."));
    const mod: SimulatedMod = { kind: kind ?? "other", lines: text.split("\n"), tags: [], qualifier, family: type ?? undefined, change: ADDED };
    const stopped = !kind ? say("Whether this modifier is a prefix or a suffix isn't in Garimpo's data, so the next steps can't be simulated.")
      : /Modifiers? allowed/.test(text) ? say("This modifier changes how many modifiers the item can have, which isn't simulated: the chain stops here.")
      : undefined;
    const notes = type ? [] : [say("The family of a guaranteed modifier isn't known: the next lists may still offer a similar one.")];
    const log: CraftLog[] = [...(lost === undefined ? [] : [step.lost(lost)]), { text: say("Added: {mod}"), mod: onOneLine(mod.lines), side: kind ?? "unknown" }];
    return step.done(plus(on, mod), log, { stopped, notes });
  };
  const use = (target: Target): CraftStage => {
    if (item.rarity !== "Magic") return step.loses(outcome, (left, place) => give(left, target, place));
    const then = give(step.as("Rare"), target);
    return then.type === "done" ? { type: "confirm", log: then.log, next: () => then } : then;
  };
  if (targets.length === 1) return use(targets[0]!);
  return {
    type: "text", title: say("Which guaranteed modifier was added?"),
    options: targets.map(({ text, kind }) => ({ text, mod: true, side: kind ?? "unknown" })),
    next: (choice) => use(targets[choice]!),
  };
}

/** A passive skill, on an amulet. A full item loses one for it: see INSTIL_REPLACES. */
function instil(step: Step): CraftStage {
  const { item } = step;
  const there = instilledOn(item);
  const add = (passive: InstilPassive, place = item.enchants.length): CraftStage => {
    const old = item.enchants[place];
    const enchants = [...item.enchants];
    enchants[place] = instilledLine(passive);
    const [first = "", second = "", third = ""] = passive.emotions;
    const log: CraftLog[] = [
      ...(old === undefined ? [] : [{ text: say("Removed: {mod}"), mod: old }]),
      { text: say("Added: {mod}"), mod: enchants[place] },
      { text: say("Emotions, in order: {first}, {second}, {third}"), vars: { first, second, third } },
    ];
    return step.done({ ...item, enchants }, log, { materials: emotionMaterials(passive), notes: old === undefined ? [] : [INSTIL_REPLACES] });
  };
  return {
    type: "instil",
    next(passive) {
      // Where two have the same name, the item doesn't say which it has: neither is refused.
      if (there.some(({ passives: [one, other] }) => !other && one?.skill === passive.skill)) return blocked(say("This passive skill is already instilled on the item."));
      if (there.length < instilledLimit(item)) return add(passive);
      if (there.length === 1) return add(passive, there[0]!.index);
      return {
        type: "text", title: say("Which instilled passive skill does it replace?"),
        options: there.map(({ index }) => ({ text: item.enchants[index]!, mod: true })),
        next: (choice) => add(passive, there[choice]!.index),
      };
    },
  };
}

/** What only has one result, which utility-crafting.ts has worked out. */
function useUtility(step: Step): CraftStage {
  const { item, method, state: { assumptions } } = step;
  const preview = step.status.preview;
  if (!preview) return blocked(NOT_KNOWN);
  if (!preview.eligible) {
    const askable = method.name === "Artificer's Orb" || utilityData.augments.some(({ name }) => name === method.name) || (method.engine.by === "runeforging" && preview.outputBase);
    return blocked(askable ? NOT_SAID : NOT_KNOWN);
  }
  const sure = (to: Partial<CopiedItem>, log: CraftLog[], more?: More): CraftStage => ({ type: "confirm", next: () => step.done({ ...item, ...to }, log, more) });

  const { nextQuality, qualityRange, qualityType, nextSockets, nextGrantedSkills: skills, outputBase } = preview;
  if (nextQuality !== undefined) return sure({ quality: nextQuality }, [qualityLog(item, nextQuality)]);
  if (qualityRange) return toQuality(step, ...qualityRange, { mayCorrupt: preview.mayCorrupt });
  if (qualityType) {
    const most = maximumQuality(item);
    if (most === undefined) return blocked(say("The maximum quality isn't known for this copy."));
    return toQuality(step, preview.replacesQuality ? 1 : Math.min(most, (item.quality ?? 0) + 1), most, { type: qualityType });
  }
  if (nextSockets !== undefined) {
    const vars = { n: nextSockets };
    if (item.gem) return sure({ gem: { ...item.gem, supportSockets: nextSockets } }, [{ text: say("Support Gem Sockets: {n}"), vars }]);
    const empty = assumptions.emptySockets;
    return sure({ augmentSockets: nextSockets }, [{ text: say("Augment Sockets: {n}"), vars }], { assumptions: empty === undefined ? assumptions : { ...assumptions, emptySockets: empty + 1 } });
  }
  if (skills) {
    const log = skills.map(({ name: skill, level }) => ({ text: say("{skill}: Level {level}"), vars: { skill, level } }));
    if (item.gem) return sure({ gem: { ...item.gem, level: skills[0]!.level } }, log);
    return sure({ grantedSkillLevels: skills, grantedSkills: skills.map(({ name, level }) => `Grants Skill: Level ${level} ${name}`) }, log);
  }
  if (preview.consumedEmptySocket) {
    const log = [{ text: say("Socketed: {mod}"), mod: onOneLine(preview.effect) }];
    return sure({ runes: [...item.runes, ...preview.effect.split("\n")] }, log, { assumptions: { ...assumptions, emptySockets: assumptions.emptySockets! - 1 } });
  }
  if (outputBase) return forge(step, outputBase, sure);
  if ("nextMirrored" in preview) return sure({ mirrored: true }, [{ text: say("Mirrored copy created: the steps continue on the copy, the original item is unchanged.") }]);
  return blocked(NOT_KNOWN);
}

/** The Verisium Anvil: another base. */
function forge({ item, context: { baseName = item.baseType, data } }: Step, base: string, sure: (to: Partial<CopiedItem>, log: CraftLog[], more: More) => CraftStage): CraftStage {
  const unique = item.rarity === "Unique";
  const recipe = anvilRecipes().find(({ input, output, oreInput, inputUnique }) => input === baseName && output === base && (oreInput || !unique || inputUnique === item.name));
  const stopped = unique || recipe?.oreInput || recipe?.outputUnique ? say("The final modifiers of this Unique aren't in Garimpo's data: the chain stops here.")
    : data.bases[base] ? undefined
    : say("The new base isn't in Garimpo's data: the chain stops here.");
  const to: Partial<CopiedItem> = {
    // A Magic item keeps the words around it.
    baseType: item.rarity === "Magic" ? item.baseType.replace(baseName, base) : base,
    name: recipe?.outputUnique || item.name,
    rarity: recipe?.oreInput ? "Unique" : item.rarity,
  };
  return sure(to, [{ text: say("New base: {base}"), vars: { base } }], { stopped });
}
