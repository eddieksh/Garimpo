/** Labels what was read on the screen, in the first of these ways that has something to say. */
import type { ModData } from "../data/game-data";
import type { CopiedItem } from "../item/item";
import { showGroundLabels, type GroundContext } from "./ground-labels";
import { isRewardList } from "./ground-prices";
import type { Label } from "./labels";
import type { ScreenLine } from "./lines";
import { findRewards, rewardLabels, tierLabels } from "./list-labels";

/** What to write over the game when its currency exchange is open, and where. Undefined: it isn't. */
export type ExchangeReader = (lines: ScreenLine[]) => Label[] | undefined;

export interface ScreenContext {
  /** Read with the game's own key for the names of what lies on the ground: nothing else is of interest. */
  auto: boolean;
  /** Null when the prices aren't wanted, or not known. */
  market: Pick<GroundContext, "values" | "units" | "uniques" | "lowest"> | null;
  item: CopiedItem | null;
  data: ModData;
  standOut: boolean;
  exchange?: ExchangeReader;
}

/** False: there was nothing to label. `show` fails once what was read is no longer on the screen, which is no reason to say it elsewhere. */
export async function labelScreen(lines: ScreenLine[], { auto, market, item, data, standOut, exchange }: ScreenContext, show: (labels: Label[], keep: boolean) => Promise<unknown>): Promise<boolean> {
  const once = (labels: Label[]) => show(labels, false).then(() => true, () => true);
  const ofExchange = exchange?.(lines);
  if (ofExchange) return once(ofExchange);
  if (market) {
    const rewards = findRewards(lines, Object.keys(market.values));
    if (!auto && isRewardList([...rewards.priced, ...rewards.others], rewards.others.length)) return once(rewardLabels(rewards, market, standOut));
    if (await showGroundLabels(lines, { ...market, bases: data.bases, best: standOut }, (labels) => show(labels, true))) return true;
  }
  if (auto) return false;
  const tiers = tierLabels(lines, item, data);
  return tiers.length > 0 && once(tiers);
}
