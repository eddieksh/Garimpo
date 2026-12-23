/** What the overlay shows: the item, seen in one of a few ways, and at times something over it. */
import type { ScreenLine } from "../ground/lines";
import type { CopiedItem } from "../item/item";
import type { ItemCopyEvent, Show } from "../shell/events";
import type { ItemStart } from "../trade/advanced-search";

/** Its modifiers; for a waystone or a tablet, what is dangerous in it; its price. */
export type Side = "item" | "map" | "price";
export type Over =
  | { what: "craft" }
  /** The trade site's whole search: from the price check's, or the item's. */
  | { what: "search"; start: ItemStart | null }
  | { what: "read"; session: number; lines: ScreenLine[]; error: string | null };
export interface Shown {
  item: CopiedItem | null;
  /** As the game copied it. */
  text: string;
  side: Side;
  over: Over | null;
  /** Beside the user's own, at once. */
  compare: boolean;
  problem: string;
}
export const NOTHING: Shown = { item: null, text: "", side: "item", over: null, compare: false, problem: "" };

/** What can be shown of an item. */
export interface Sides { map: boolean; price: boolean }

const overFor = (show: Show): Over | null => (show === "craft" ? { what: "craft" } : show === "search" ? { what: "search", start: null } : null);

function sideFor(show: Show, sides: Sides): Side {
  if (show === "price" && sides.price) return "price";
  return sides.map && (show === "item" || show === "compare") ? "map" : "item";
}

/** An item was copied, or not, for one of the shortcuts. `visible`: the overlay is on the screen. */
export function afterCopy(now: Shown, event: ItemCopyEvent, read: { item: CopiedItem | null; sides: Sides; notAnItem: string }, visible: boolean): Shown {
  const over = overFor(event.show);
  if (event.error === undefined) {
    const { item, sides, notAnItem } = read;
    return { item, text: event.text, side: sideFor(event.show, sides), over, compare: event.show === "compare", problem: item || over ? "" : notAnItem };
  }
  // The mouse isn't on the item any more: the one shown is the one that is meant.
  if (now.item && visible) return over && now.over?.what !== over.what ? { ...now, over } : now;
  // These two are of use without any item.
  return { ...NOTHING, over, problem: over ? "" : event.error };
}

/** Crafting, or the search, over what is shown; or away again. */
export const toggled = (now: Shown, what: "craft" | "search"): Shown => ({ ...now, over: now.over?.what === what ? null : overFor(what) });

export const isEmpty = ({ item, over, problem }: Shown) => !item && !over && !problem;
