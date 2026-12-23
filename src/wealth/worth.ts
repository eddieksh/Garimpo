// What a point is worth, at its own prices.

import { pointsOf, type Archive, type Point } from "./archive";
import { leastOf } from "./count";

const isPrice = (value: number | undefined): value is number => value !== undefined && value > 0 && Number.isFinite(value);

/** Of one of them. Undefined: there was no price. */
export function priceIn(unit: "exalted" | "divine", { quote }: Point, name: string): number | undefined {
  const [price, rate] = [quote?.values[name], quote?.units[unit]];
  return isPrice(price) && isPrice(rate) ? price / rate : undefined;
}
/** Of all there are in a tab, in divines. None of them is worth nothing, with or without a price. */
export function worthOf(point: Point, tabId: string, name: string): number | undefined {
  const count = leastOf(point.readings[tabId]?.counts[name]);
  if (!count) return count;
  const price = priceIn("divine", point, name);
  return price && count * price;
}

export interface Total {
  /** Undefined: nothing says what a divine was. */
  divines?: number;
  /** Left out of it. */
  unread: number;
  unpriced: number;
}
/** Of one tab, or of all the league's. */
export function totalOf(point: Point, tabId?: string): Total {
  let divines = 0, unread = 0, unpriced = 0;
  for (const id of tabId ? [tabId] : Object.keys(point.readings)) for (const [name, count] of Object.entries(point.readings[id]?.counts ?? {})) {
    const worth = worthOf(point, id, name);
    if (count.kind === "unknown") unread++;
    else if (worth === undefined) unpriced++;
    else divines += worth;
  }
  return { ...(isPrice(point.quote?.units.divine) && { divines }), unread, unpriced };
}
/** Of the league, from the first point to the last. */
export const history = (archive: Archive, league: string) =>
  pointsOf(archive, league).flatMap((point) => {
    const { divines } = totalOf(point);
    return divines === undefined ? [] : [{ id: point.id, at: point.at, divines }];
  });
