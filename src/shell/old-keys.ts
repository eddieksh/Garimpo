// What the windows remember had other names up to 0.6. Renamed once, before anything reads them:
// main.ts imports this file first.

const RENAMED: Record<string, string> = {
  "lazypoe2-prices": "garimpo.prices",
  "lazypoe2-uniques": "garimpo.uniques",
  "lazypoe2-craft-profit": "garimpo.craftProfit",
  "lazypoe2-options-place": "garimpo.optionsPlace",
  "lazypoe2-wealth-v1": "garimpo.wealth1",
  "lazypoe2-wealth-v2": "garimpo.wealth2",
  "lazypoe2-wealth-view": "garimpo.wealthView",
  "lazypoe2.theme": "garimpo.theme",
};
/** Downloaded again: not worth keeping. */
const DROPPED = ["lazypoe2.modData", "lazypoe2.modDataChecked"];

export function renameOldKeys(store: Pick<Storage, "getItem" | "setItem" | "removeItem">) {
  for (const key of DROPPED) store.removeItem(key);
  for (const [before, now] of Object.entries(RENAMED)) {
    const value = store.getItem(before);
    if (value === null) continue;
    // Removed first: there may not be room for both.
    store.removeItem(before);
    if (store.getItem(now) !== null) continue;
    try {
      store.setItem(now, value);
    } catch {
      store.setItem(before, value);
    }
  }
}

if (typeof localStorage !== "undefined") renameOldKeys(localStorage);
