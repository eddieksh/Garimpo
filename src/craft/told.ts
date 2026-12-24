// What is said over the game when the exchange was read: the price, and what it does to the recipe it belongs to.
import { t } from "../i18n/i18n";
import { formatPrice, type PriceUnit } from "../market/prices";
import { percent } from "../market/rows";
import type { ExchangeSeen } from "../ground/exchange-read";
import { labelsFor, type Label } from "../ground/labels";
import { inOrder } from "./recipes";
import { lastSeen, type priceSeen } from "./seen-prices";

export const SHORT: Record<PriceUnit, string> = { exalted: "ex", chaos: "chaos", divine: "div" };

/** `worth`: Exalted Orbs of one of the currency. */
export function tellSeen({ name, side, price }: NonNullable<ReturnType<typeof priceSeen>>, league: string, names: string[], worth: (unit: PriceUnit) => number, now: number): string[] {
  const read = t(side === "buy" ? "Read: {name} costs {price}" : "Read: {name} sells for {price}", { name, price: `${formatPrice(price.price)} ${SHORT[price.unit]}` });
  const recipe = inOrder(names).find(({ parts, to }) => (side === "sell" ? to === name : parts.some((part) => part.name === name)));
  if (!recipe) return [read];
  const costs = recipe.parts.map((part) => ({ ...part, seen: lastSeen(league, part.name, "buy", now) }));
  const sale = lastSeen(league, recipe.to, "sell", now);
  const missing = costs.find(({ seen }) => !seen);
  if (missing) return [read, t("Now read the purchase of {name}", { name: missing.name })];
  if (!sale) return [read, t("Now read the sale of {name}", { name: recipe.to })];
  const cost = costs.reduce((sum, { seen, count }) => sum + seen!.price * worth(seen!.unit) * count, 0);
  const margin = ((sale.price * worth(sale.unit)) / cost - 1) * 100;
  return [read, t(margin > 0 ? "{name}: profit of {margin}" : "{name}: loss of {margin}", { name: recipe.to, margin: percent(Math.abs(margin)).replace("+", "") })];
}

/** Above the exchange's title, one under the other. */
export function labelsAbove({ title: { x, y, width, height } }: Pick<ExchangeSeen, "title">, texts: string[]): Label[] {
  return labelsFor(texts.map((text, place) => ({ of: { x: x - width, y: Math.round(y - height * 2.2 * (texts.length - place + 0.4)), width, height }, name: "", text })), false);
}
