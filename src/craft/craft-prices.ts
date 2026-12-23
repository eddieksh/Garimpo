// What crafting costs, in the units the user chose. Without any, no price is shown.

import { priceLabel, prices, valueLabel } from "../market/prices";
import type { Material } from "../saved/entry";
import { stepsCost } from "./craft-session";

export interface CraftCost {
  /** "": there is no price for any of it. */
  total: string;
  /** What the total leaves out. */
  missing: string[];
}
export interface CraftPrices {
  shown: boolean;
  of: (name: string) => string;
  all: (materials: Material[]) => CraftCost;
  /** "" too where one has no price. */
  together: (materials: Material[]) => string;
}
export function craftPrices(units: string[] = []): CraftPrices {
  function all(materials: Material[]): CraftCost {
    const { total, missing } = stepsCost([{ materials }], prices.snapshot?.values);
    return { total: total > 0 ? valueLabel(total, units) : "", missing };
  }
  return {
    shown: units.length > 0,
    of: (name) => (units.length ? priceLabel(name, units) : ""),
    all,
    together(materials) {
      const { total, missing } = all(materials);
      return missing.length ? "" : total;
    },
  };
}
