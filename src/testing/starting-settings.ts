// The settings of someone who has just installed Garimpo, as src-tauri/src/settings/model.rs makes them.

import { DEFAULT_SHORTCUTS, NO_SHORTCUTS } from "../options/keys";
import { DEFAULT_TEXT_COLORS, type Settings } from "../options/settings";

const UNSCORED = ["Unique", "Charms", "Life Flasks", "Mana Flasks", "Coins", "Tablets", "Relics"];
export const STARTING_SETTINGS: Settings = {
  theme: "garimpo", language: "auto",
  shortcuts: DEFAULT_SHORTCUTS, altShortcuts: NO_SHORTCUTS,
  overlay: { scale: 1, position: null, opacity: 0.95, hiddenSections: [], twoColumns: true, currencyBar: true, pinnedStays: true, strikeRemoved: true },
  hotCorner: { enabled: true, corner: "topRight", delayMs: 2000, inGame: true },
  dock: { enabled: true, folded: false, craft: false, top: 0.27 },
  textColors: DEFAULT_TEXT_COLORS,
  notepad: [], noteDetails: [],
  screenRead: true, groundOnAlt: true, screenReadBest: true, screenReadBestColor: "#2fd6a6",
  showChances: true, defaultCurrencies: ["transmute", "aug", "regal", "alch", "exalted"], currencyMulti: false,
  itemCheck: {
    enabled: true, showScore: true, compare: true,
    levels: [
      { min: null, max: 300, label: "Bad gear", color: "#ff8a8a", listing: "dim" }, { min: 300, max: 420, label: "Good gear", color: "#f0a65a", listing: "normal" },
      { min: 420, max: null, label: "Awesome gear", color: "#8fd6a8", listing: "highlight" },
    ],
    tradeVerdicts: false, gradeFrame: "none", scoreFrame: "none", scoreSkip: UNSCORED, tradeSkip: UNSCORED, weaponSets: "swap", activeSet: 1,
  },
  mapCheck: { enabled: true, active: 0, profiles: [{ name: "Default", brick: [], danger: [], wanted: [], items: { mode: "global", rules: [] } }] },
  myGear: {},
  prices: { enabled: true, league: "", units: ["exalted"] },
  trade: {
    sameBase: false, minPercent: 90, saleType: "securable", tickTierMin: 1, tickTier: 2, bestTiers: 2, listings: 20,
    uniqueTicks: "rolled", startTicks: "settings", account: "", rarityFilter: "none",
  },
  hunter: { enabled: false, discount: 50, sound: true, showSeconds: 20, watches: [] },
  followed: [],
  craftAlert: false, demandTracker: false,
  chatCommands: false, playedCommand: false,
  checkUpdates: true, lastUpdateCheck: 0, lastSeenVersion: "", quitWithGame: false,
};
