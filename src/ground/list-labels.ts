/** The labels for what is on a page of the game: the values of a list of rewards, the tiers of modifiers. */
import type { ModData } from "../data/game-data";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import { labelsFor, withNote, worth, type Label, type Units } from "./labels";
import { listed, type ScreenLine } from "./lines";
import { matchModifiers, tiersOf, type ModifierMatch } from "./modifier-match";
import { matchNames, otherRewards, type NameMatch } from "./name-match";
import { modifiersToRead } from "./readable-modifiers";

export interface Market { values: Record<string, number>; units: Units }

export interface Rewards { priced: NameMatch[]; others: ScreenLine[] }
export function findRewards(lines: ScreenLine[], names: string[]): Rewards {
  const priced = matchNames(lines, names);
  return { priced, others: otherRewards(lines, priced) };
}

/** Of a list: the values and, for what has none, that there is none. */
export function rewardLabels({ priced, others }: Rewards, { values, units }: Market, standOut: boolean): Label[] {
  const list = new Set<object>(listed([...priced, ...others]));
  const tags = [
    ...priced.filter((one) => list.has(one)).map((one) => {
      const value = values[one.name] * one.count;
      return { of: one, name: one.name, rank: value, ...(worth(value, units) ?? { text: "?" }) };
    }),
    ...others.filter((one) => list.has(one)).map((one) => ({ of: one, name: one.text, text: t("no price"), muted: true })),
  ];
  return withNote(labelsFor(tags, standOut));
}

/** "T2/5 · 40%", and a mark for those that only the Abyss gives. */
export function tierText({ rank, roll, family }: ModifierMatch): string {
  const within = roll === undefined ? "" : ` · ${Math.round(roll * 100)}%`;
  return `T${rank ?? "?"}/${tiersOf(family).length}${within}${family.abyssal ? " ◆" : ""}`;
}

export function tierLabels(lines: ScreenLine[], item: CopiedItem | null, data: ModData): Label[] {
  // The item's own modifiers may be on the screen too, above what the Well of Souls says of it.
  const well = lines.find(({ text }) => /well of souls to reveal/i.test(text));
  const found = matchModifiers(lines, modifiersToRead(item, lines, data)).filter(({ rank, y }) => rank && (!well || y > well.y));
  return withNote(labelsFor(found.map((one) => ({ of: one, name: one.text, text: tierText(one), rank: -one.rank! })), true));
}
