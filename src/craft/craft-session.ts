// The steps simulated on an item, one after the other. The item is a copy: nothing reaches the game.

import type { CopiedItem } from "../item/item";
import type { CraftMethod, ModSide } from "./methods";
import type { UtilityAssumptions } from "./utility-crafting";

/** The item as a step leaves it. */
export interface CraftState {
  item: CopiedItem;
  /** What the user said of it, and the copy doesn't tell. */
  assumptions: UtilityAssumptions;
  /** What isn't exact about it any more. */
  notes: string[];
  /** Why there can be no other step. */
  stopped?: string;
}
/** Something that happened, for t(). */
export interface CraftLog {
  text: string;
  mod?: string;
  vars?: Record<string, string | number>;
  side?: ModSide;
}
export interface CraftStep {
  method: CraftMethod;
  omens: string[];
  materials: { name: string; count: number }[];
  log: CraftLog[];
  state: CraftState;
}
export interface CraftSession {
  start: CraftState;
  steps: CraftStep[];
}

/** They are there for as long as their item is: the user may look at its price and come back. */
export const craftSessions = new WeakMap<CopiedItem, CraftSession>();
export const newSession = (item: CopiedItem): CraftSession => ({ start: { item, assumptions: {}, notes: [] }, steps: [] });
export const currentState = ({ start, steps }: CraftSession): CraftState => steps[steps.length - 1]?.state ?? start;

/** `missing`: the materials with no price, which the total leaves out. */
export function stepsCost(steps: Pick<CraftStep, "materials">[], prices: Record<string, number> = {}): { total: number; missing: string[] } {
  const all = steps.flatMap(({ materials }) => materials);
  const hasPrice = ({ name }: { name: string }) => Number.isFinite(prices[name]) && prices[name]! > 0;
  return {
    total: all.filter(hasPrice).reduce((sum, { name, count }) => sum + count * prices[name]!, 0),
    missing: [...new Set(all.filter((material) => !hasPrice(material)).map(({ name }) => name))],
  };
}
