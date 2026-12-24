// The prices of a recipe as they are shown: in the currency it is most traded for, those seen in the game first.
import { CURRENCY } from "../market/poe-ninja";
import { prices, type PriceUnit } from "../market/prices";
import { asRatio } from "./order";
import type { CheckedIdea, Way } from "./pairs";

/** Exalted Orbs of one of the currency. */
export const worth = (unit: PriceUnit) => {
  const { units } = prices.snapshot ?? {};
  return (units?.[unit] ?? 0) / (units?.exalted ?? 1);
};
/** Of one of each, in the currency it is most traded for: as seen in the game, or else by the averages. */
export function pricesOf({ ways: [way], real }: CheckedIdea): Way {
  if (!real) return way!;
  const [sell, ...buy] = [...real.all].reverse().map(({ price }) => price / worth(way!.unit));
  return { ...way!, buy: buy.reverse(), sell: sell! };
}
/** What the game shows for each: what is wanted, then what is given. */
export function inGame(idea: CheckedIdea) {
  const { unit, buy, sell } = pricesOf(idea);
  return [...idea.parts.map(({ name }) => name), idea.to].map((name, place, all) => {
    const buying = place < all.length - 1;
    return {
      name, buying, at: idea.real?.all[place]?.at,
      want: buying ? name : CURRENCY[unit], have: buying ? CURRENCY[unit] : name,
      ratio: buying ? asRatio(1, buy[place]!) : asRatio(sell, 1),
    };
  });
}
