// A price in Exalted Orbs, said as players say it: in Divine Orbs from where that is shorter.

import { formatPrice, prices } from "./prices";
import { shortPrice } from "./rows";

/** Unknown until the prices are there. */
export function divineInExalted(): number | undefined {
  const { divine, exalted } = prices.snapshot?.units ?? {};
  return divine && exalted ? divine / exalted : undefined;
}
export const priceText = (exalted: number) => shortPrice(exalted, divineInExalted(), formatPrice);
