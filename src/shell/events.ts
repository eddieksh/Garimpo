/** What the shortcut that took the item is for (item_check.rs). */
export type Show = "item" | "price" | "site" | "compare" | "craft" | "search";
/** "item-copy". `window`: the overlay that shows it. */
export type ItemCopyEvent = { show: Show; window: string } & ({ text: string; error?: undefined } | { error: string; text?: undefined });
