// The overlay's part of the exchange: reads it, keeps the price for the craft page, and says what it means.
import type { Label } from "../ground/labels";
import { readExchange } from "../ground/exchange-read";
import type { ScreenLine } from "../ground/lines";
import { t } from "../i18n/i18n";
import { CURRENCY, type Snapshot } from "../market/poe-ninja";
import { keepSeen, priceSeen } from "./seen-prices";
import { labelsAbove, tellSeen } from "./told";

export function exchangeLabels(lines: ScreenLine[], market: Snapshot, now = Date.now()): Label[] | undefined {
  const names = [...new Set([...Object.keys(market.values), ...Object.values(CURRENCY)])];
  const read = readExchange(lines, names);
  if (!read) return undefined;
  if (!read.ratio) return labelsAbove(read, [t("The exchange couldn't be read: choose the two items, leave them in view and press again.")]);
  const found = priceSeen(read, now);
  if (!found) return labelsAbove(read, [t("Only a trade of an item for Exalted, Chaos or Divine Orbs tells its price.")]);
  keepSeen(market.league, found);
  const exalted = market.units.exalted ?? 1;
  return labelsAbove(read, tellSeen(found, market.league, names, (unit) => (market.units[unit] ?? NaN) / exalted, now));
}
