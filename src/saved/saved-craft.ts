// A simulated craft, to the file and back.

import { craftContext } from "../craft/craft-item";
import type { CraftLog, CraftSession, CraftState, CraftStep } from "../craft/craft-session";
import { craftMethods } from "../craft/methods";
import type { UtilityAssumptions } from "../craft/utility-crafting";
import type { ModData } from "../data/game-data";
import type { CopiedItem, ItemMod } from "../item/item";
import { Problems, asSaved, fieldsOf, is, listOf, materialsOf, pick, textsOf, type Fields, type Problem, type SavedAbout } from "./entry";

const say = (text: string) => text;

/** The step that was being prepared. */
export interface CraftDraft {
  method: string | null;
  omens: string[];
  /** The modifiers clicked, by their place on the item. */
  marks: number[];
}

/** A method goes by its name: what it does may be known better when it is opened. */
export const packCraft = ({ start, steps }: CraftSession, draft: CraftDraft): unknown =>
  asSaved({ start, steps: steps.map((step) => ({ ...step, method: step.method.name })), draft });

export const itemLabel = ({ name, baseType }: CopiedItem) => (name ? [name, baseType].filter(Boolean).join(", ") : baseType);
export function aboutCraft({ start, steps }: CraftSession): SavedAbout {
  const counts = new Map<string, number>();
  for (const { name, count } of steps.flatMap(({ materials }) => materials)) counts.set(name, count + (counts.get(name) ?? 0));
  return { label: itemLabel(start.item), steps: steps.length, materials: Array.from(counts, ([name, count]) => ({ name, count })) };
}
/** The one used the most, to call the craft by; "": none yet. */
export function mainMethod({ steps }: CraftSession): string {
  const uses = new Map<string, number>();
  for (const { method: { name } } of steps) uses.set(name, 1 + (uses.get(name) ?? 0));
  return [...uses].reduce((most, one) => (one[1] > most[1] ? one : most), ["", 0] as [string, number])[0];
}

// ---- Back

function readMod(value: unknown): ItemMod | undefined {
  const mod = fieldsOf(value);
  const lines = textsOf(mod.lines);
  if (!["prefix", "suffix", "implicit", "unique", "other"].includes(mod.kind as string) || !lines.length) return undefined;
  return { ...pick(mod, is.text, "qualifier", "name", "family", "change"), ...pick(mod, is.number, "tier"), kind: mod.kind as ItemMod["kind"], tags: textsOf(mod.tags), lines };
}

/** `lost`: how many modifiers can't be read. Without its class, rarity and base there is no item. */
function readItem(value: unknown): { item: CopiedItem; lost: number } | undefined {
  const from = fieldsOf(value);
  const { itemClass, rarity, baseType } = from;
  if (!is.text(itemClass) || !is.text(rarity) || !is.text(baseType)) return undefined;
  const mods = listOf(from.mods).map(readMod);
  const read = mods.filter((mod): mod is ItemMod => mod !== undefined);
  const levels = listOf(from.grantedSkillLevels).map(fieldsOf).filter(({ name, level }) => is.text(name) && is.number(level));
  const isGem = (gem: unknown): gem is Fields => is.fields(gem) && (gem.kind === "skill" || gem.kind === "support");
  const item = {
    ...pick(from, is.text, "name", "qualityType", "note"),
    ...pick(from, is.number, "itemLevel", "requiredLevel", "quality", "augmentSockets", "unidentifiedTier", "stackSize"),
    ...pick(from, is.boolean, "sanctified", "mirrored"),
    ...pick(from, is.texts, "grantedSkills", "allocations", "properties"),
    ...pick(from, is.fields, "weapon", "defences"),
    ...pick(from, isGem, "gem"),
    ...(levels.length && { grantedSkillLevels: levels }),
    itemClass, rarity, baseType, mods: read, runes: textsOf(from.runes), enchants: textsOf(from.enchants),
    corrupted: from.corrupted === true, unidentified: from.unidentified === true, isAdvancedCopy: from.isAdvancedCopy === true,
  };
  return { item: item as unknown as CopiedItem, lost: mods.length - read.length };
}

function readLog(value: unknown): CraftLog[] {
  const said = fieldsOf(value);
  return is.text(said.text) ? [{ ...pick(said, is.text, "mod", "side"), ...pick(said, is.fields, "vars"), text: said.text } as CraftLog] : [];
}

/** Undefined: there is no item in it. */
export function openCraft(data: unknown, version: unknown, modData: ModData): { session: CraftSession; draft: CraftDraft; problems: Problem[] } | undefined {
  const source = fieldsOf(data);
  const problems = new Problems(version);
  let lost = 0;
  const readState = (value: unknown): CraftState | undefined => {
    const from = fieldsOf(value);
    const read = readItem(from.item);
    if (!read || !worksWith(read.item, modData)) return undefined;
    lost += read.lost;
    const said = fieldsOf(from.assumptions);
    const assumptions: UtilityAssumptions = { ...pick(said, is.number, "socketLimit", "emptySockets"), ...pick(said, is.boolean, "augmentRestrictionsChecked", "benchUnlocked") };
    return { item: read.item, assumptions, notes: textsOf(from.notes), ...pick(from, is.text, "stopped") };
  };

  // Without the item it started from, it starts after the first step that left one.
  const saved = listOf(source.steps).map(fieldsOf);
  let start = readState(source.start);
  let first = 0;
  while (!start && first < saved.length) start = readState(saved[first++]!.state);
  if (!start) return undefined;
  problems.add(first, say("The starting item can't be read: this craft opens on the item after step {n}."), { n: first });

  const methods = new Map(craftMethods(modData).map((method) => [method.name, method]));
  const gone: string[] = [];
  const steps: CraftStep[] = [];
  for (const step of saved.slice(first)) {
    const { method: name } = step;
    const state = readState(step.state);
    if (!state || !is.text(name)) break;
    const omens = textsOf(step.omens);
    gone.push(...[name, ...omens].filter((one) => !methods.has(one)));
    steps.push({
      method: methods.get(name) ?? { name, family: "removed", engine: { by: "none", why: "" }, effect: "" },
      omens, materials: materialsOf(step.materials), log: listOf(step.log).flatMap(readLog), state,
    });
  }
  const whole = first + steps.length === saved.length;
  problems.add(!whole, say("Step {n} can't be read: this craft stops before it."), { n: first + steps.length + 1 });
  problems.add(lost, say("{n} modifiers of the item can't be read: they are left out."), { n: lost });
  problems.add(gone, say("No longer among Garimpo's methods: {names}. The steps already done with them are kept as saved."));

  // What was being prepared was for the item after the last step.
  const { method: next, omens, marks } = whole ? fieldsOf(source.draft) : {};
  const method = is.text(next) && methods.has(next) ? next : null;
  problems.add(is.text(next) && !method, say("The method being prepared, {name}, is no longer in Garimpo."), { name: String(next) });
  const { mods } = (steps[steps.length - 1]?.state ?? start).item;
  const draft: CraftDraft = {
    method,
    omens: textsOf(omens).filter((omen) => methods.has(omen)),
    marks: method ? listOf(marks).filter((place): place is number => Number.isInteger(place) && mods[place as number] !== undefined) : [],
  };
  return { session: { start, steps }, draft, problems: problems.all };
}

/** The page works the methods out for it as soon as it is open: it can't be one that fails. */
function worksWith(item: CopiedItem, data: ModData): boolean {
  try {
    craftContext(item, data, []);
    return true;
  } catch {
    return false;
  }
}
