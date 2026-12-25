// What the user set. src-tauri/src/settings/model.rs keeps it, with what each starts at: the two say the same.

import { invoke } from "@tauri-apps/api/core";
import type { CurrencyId } from "../craft/currencies";
import type { HunterSettings } from "../hunter/hunter";
import type { ItemRules } from "../item/tier-rules";
import type { FollowedItem } from "../market/rows";
import type { NoteDetails } from "../notes/note";
import type { RarityFilter, StartTicks, UniqueTicks } from "../trade/search-options";
import type { Changes } from "./changes";
import type { Shortcuts } from "./keys";

const say = (text: string) => text;

export interface Settings {
  theme: "garimpo" | "minimal";
  /** "auto": that of Windows. */
  language: "auto" | "en" | "pt";

  // Keys and windows
  shortcuts: Shortcuts;
  /** The second key of each. */
  altShortcuts: Shortcuts;
  overlay: {
    /** Of its usual size. */
    scale: number;
    /** Where the user put it, from the game's corner, in the screen's own dots. */
    position: { x: number; y: number } | null;
    /** From 0.3 to 1. */
    opacity: number;
    hiddenSections: ItemSection[];
    /** Taller than the game: prefixes beside suffixes, rather than a scroll. */
    twoColumns: boolean;
    currencyBar: boolean;
    /** A pinned overlay keeps its item, and the next one opens another. */
    pinnedStays: boolean;
    /** What a currency would remove is struck through too. */
    strikeRemoved: boolean;
  };
  /** The mouse left in a corner of the screen opens Garimpo. */
  hotCorner: { enabled: boolean; corner: "topLeft" | "topRight"; delayMs: number; /** Also from the game. */ inGame: boolean };
  /** The bar at the right of the game. `folded`: its logo alone, until the mouse is on it. `top`: of the game's height. */
  dock: { enabled: boolean; folded: boolean; /** The live craft profit is in it. */ craft: boolean; top: number };
  textColors: TextColors;

  // The user's own words
  notepad: string[];
  noteDetails: NoteDetails[];

  // Reading the screen
  screenRead: boolean;
  /** Also when the game's own key shows the names on the ground: once for each press. */
  groundOnAlt: boolean;
  /** The label worth the most in a colour of its own. */
  screenReadBest: boolean;
  screenReadBestColor: string;

  // Items and crafting
  /** Tells over the game when a recipe begins to look good. */
  craftAlert: boolean;
  /** Follows offers of the trade site to tell what sells fast. */
  demandTracker: boolean;
  /** How likely each modifier is. */
  showChances: boolean;
  /** Ticked on every item they work on. */
  defaultCurrencies: CurrencyId[];
  /** More than one ticked at a time. */
  currencyMulti: boolean;
  itemCheck: ItemCheck;
  mapCheck: MapCheck;
  /** What the user wears: the copied text of each, by its place. */
  myGear: Record<string, string>;

  // Market
  /** `league`: as poe.ninja calls it; "": the current one. */
  prices: { enabled: boolean; league: string; units: ("exalted" | "chaos" | "divine")[] };
  trade: {
    /** Only offers of the same base, or of all its kind. */
    sameBase: boolean;
    /** Of each of the item's values, in %: the least asked for. */
    minPercent: number;
    saleType: SaleType;
    /** Ticked at first: the modifiers of the tiers from one to the other… */
    tickTierMin: number;
    tickTier: number;
    /** …and, where there are none, those of the item's so many best. */
    bestTiers: number;
    listings: number;
    uniqueTicks: UniqueTicks;
    startTicks: StartTicks;
    /** "Name#1234": one's own offers are no price. */
    account: string;
    rarityFilter: RarityFilter;
  };
  hunter: HunterSettings;
  followed: FollowedItem[];

  /** Each against GGG's rule of one action for each key: off, until the user says otherwise. */
  chatCommands: boolean;
  playedCommand: boolean;

  // Garimpo itself
  checkUpdates: boolean;
  /** In seconds. */
  lastUpdateCheck: number;
  /** The version whose news were seen. */
  lastSeenVersion: string;
  quitWithGame: boolean;
}

/** As the trade site calls them. */
export type SaleType = "securable" | "available" | "onlineleague" | "online" | "any";

/** What one build wants. Modifiers are texts with "#" for their numbers. */
export interface MapProfile {
  name: string;
  /** Can't be run. */
  brick?: string[];
  danger: string[];
  wanted: string[];
  items?: ItemRules;
}
export interface MapCheck {
  enabled: boolean;
  /** Its place among them. */
  active: number;
  profiles: MapProfile[];
}

/** The part of the overlay that has the colour. */
export type FrameSpot = "none" | "title" | "border";
export type ListingLook = "highlight" | "normal" | "dim";
/** What a score is called. Null: no end on that side. No colour or look: by its place among them. */
export interface ScoreLevel {
  min: number | null;
  max?: number | null;
  label: string;
  color?: string;
  listing?: ListingLook | "";
}
export interface ItemCheck {
  enabled: boolean;
  showScore: boolean;
  /** Buttons to keep an item as one's own, and to compare with it. */
  compare: boolean;
  /** Worst first. */
  levels: ScoreLevel[];
  /** The offers of the price check too. */
  tradeVerdicts: boolean;
  /** Where the overlay has the colour of most of the item's tiers, and that of its score. */
  gradeFrame: FrameSpot;
  scoreFrame: FrameSpot;
  /** Item types that have no score, and those whose offers have none. */
  scoreSkip?: string[];
  tradeSkip?: string[];
  /** Only the weapon set in use counts, or the two. */
  weaponSets?: "swap" | "both";
  activeSet?: 1 | 2;
}

/** The parts of an item that the overlay can do without. */
export type ItemSection = "dps" | "possible" | "enchants" | "essences" | "source";
export const ITEM_SECTIONS: { id: ItemSection; name: string }[] = [
  { id: "dps", name: say("Weapon DPS") },
  { id: "possible", name: say("Possible mods (Can roll…)") },
  { id: "enchants", name: say("Vaal Orb enchantments") },
  { id: "essences", name: say("Essences") },
  { id: "source", name: say("Note on the values shown") },
];

/** "#rrggbb" each. */
export type TextColors = Record<"currentMods" | "possibleMods" | "canRoll" | "destructive" | "priceBars", string>;
export const DEFAULT_TEXT_COLORS: TextColors = { currentMods: "#8888ff", possibleMods: "#c9c2ad", canRoll: "#7bc67b", destructive: "#e05a4f", priceBars: "#4f8f7b" };

const setStyle = (name: string, value: string) => document.documentElement.style.setProperty(name, value);
/** For the styles: "canRoll" is their --can-roll. */
export function applyTextColors(colors?: Partial<TextColors>) {
  for (const [name, color] of Object.entries({ ...DEFAULT_TEXT_COLORS, ...colors })) setStyle(`--${name.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)}`, color);
}
export const applyStrikeRemoved = (strike = true) => setStyle("--removed-line", strike ? "line-through" : "none");

export const getSettings = () => invoke<Settings>("get_settings");
/** Returns all of them, as they are then. */
export const saveSettings = (changes: Changes<Settings>) => invoke<Settings>("save_settings", { changes });
