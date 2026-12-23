/** What is written over the game, at the right of what was read there (labels.rs, LabelsView.vue). */
import { exactPrices } from "./ground-prices";
import { inReadingOrder, column, rightOf, type Box } from "./lines";
import { t } from "../i18n/i18n";
import { currencyIcon } from "../trade/listing";

const say = (text: string) => text;

export type Units = Partial<Record<"exalted" | "divine" | "chaos", number>>;
export interface Amount { amount: string; unit: string; icon?: string }
export interface Label {
  x: number;
  y: number;
  height: number;
  /** What it is of; nothing for what is about them all. */
  name: string;
  /** Before the value ("min.", "≈"), or in its place. */
  text: string;
  prices: Amount[];
  /** There is no value. */
  muted: boolean;
  /** Worth the most of them. */
  best: boolean;
}

const UNITS = { divine: "div", exalted: "ex", chaos: "chaos" };
/** A value, with the pictures of its currencies. Undefined when it can't be told in any. */
export function worth(value: number, units: Units, before = ""): Pick<Label, "text" | "prices"> | undefined {
  const prices = exactPrices(value, units).map(({ currency, amount }) => ({ amount, unit: UNITS[currency], icon: currencyIcon(currency) }));
  return prices.length ? { text: before, prices } : undefined;
}

export interface Tag { of: Box; name: string; text?: string; prices?: Amount[]; muted?: boolean; /** How good it is, against the others. */ rank?: number }

/** `standOut`: the best of several is marked. */
export function labelsFor(tags: Tag[], standOut: boolean): Label[] {
  const ranks = tags.flatMap(({ rank }) => rank ?? []);
  const highest = standOut && ranks.length > 1 ? Math.max(...ranks) : undefined;
  return tags.map(({ of, name, text = "", prices = [], muted = false, rank }) => ({
    x: rightOf(of), y: of.y, height: of.height, name, text, prices, muted, best: rank !== undefined && rank === highest,
  }));
}

export const MISREAD = say("Experimental OCR: a line may be missed or misread");
/** Above the list, and not above a name read elsewhere. */
export function withNote(labels: Label[]): Label[] {
  const [top] = inReadingOrder(column(labels.map((label) => ({ ...label, width: 0 }))));
  if (!top) return labels;
  return [...labels, { x: top.x, y: Math.round(top.y - top.height * 1.4), height: top.height, name: "", text: t(MISREAD), prices: [], muted: true, best: false }];
}
