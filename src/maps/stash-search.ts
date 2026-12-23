// A search to paste in the game's stash or vendor box: waystones the user's build can run, from the
// marks of its profile (map check). "!a|b" leaves out what has a or b; "a|b" keeps what has one.
// The box reads the game's own texts: these are the English client's.

import type { MapProfile } from "../options/settings";

/** Characters the game's search box holds. */
export const SEARCH_LIMIT = 250;
export const TOP_TIER = 16;

export interface SearchWishes {
  /** Leave dangerous modifiers out too, not the bricks alone. */
  danger: boolean;
  /** Only waystones with a wanted modifier. */
  wanted: boolean;
  /** Lowest waystone tier; 1: any. */
  tier: number;
}
export interface StashSearch {
  /** "" when there is nothing to ask. */
  text: string;
  /** Marked modifiers that found no room in the box. */
  left: string[];
}

/** What every waystone says, whatever its modifiers: a fragment found here would match them all. */
const EVERY_WAYSTONE = [
  "waystone tier: 15", "waystone (tier 15)", "revives available: 0", "monster pack size: +17%", "magic monsters: +29%", "rare monsters: +29%",
  "monster rarity: +10%", "monster effectiveness: +10%", "item rarity: +34%", "waystone drop chance: +100%", "item level: 79", "rarity: rare", "corrupted", "unidentified",
  "item class: waystones", "rarity: normal", "rarity: magic", "mirrored", "quality: +20%",
  "increased number of magic monsters", "increased number of rare monsters", "increased quantity of waystones found", "increased waystones found in area",
  "increased rarity of items found", "increased quantity of items found", "increased pack size", "increased experience gain",
  "can be used in a map device, allowing you to enter a map. waystones can only be used once.",
];
const SHORTEST = 5;

/** The shortest piece of a modifier's text that no other text has; undefined when all of it is shared. */
export function fragment(key: string, others: string[]): string | undefined {
  // Numbers ("#") change with the roll, and signs mean something in the search.
  const runs = key.toLowerCase().split(/[^a-z' ,]+/).map((r) => r.trim()).filter((r) => r.length >= SHORTEST);
  const longest = Math.max(0, ...runs.map((r) => r.length));
  for (let size = SHORTEST; size <= longest; size++) {
    for (const run of runs)
      for (let i = 0; i + size <= run.length; i++) {
        const piece = run.slice(i, i + size);
        if (piece.trim() === piece && !others.some((o) => o.includes(piece))) return piece;
      }
  }
  return undefined;
}

/** Waystones of this tier and up. */
function tierTerm(tier: number): string {
  if (tier <= 1) return "";
  if (tier >= TOP_TIER) return `"tier ${TOP_TIER}"`;
  if (tier >= 10) return `"tier 1[${tier - 10}-6]"`;
  return `"tier ([${tier}-9]|1[0-6])"`;
}

/** The pieces that fit in `room`, joined, and the modifiers left out. */
function group(keys: string[], mods: string[], together: string[], start: string, room: number): { term: string; left: string[] } {
  const left: string[] = [];
  const pieces: string[] = [];
  // Modifiers asked for together may share a piece: only the others must not have it.
  const others = [...EVERY_WAYSTONE, ...mods.filter((m) => !together.includes(m))].map((m) => m.toLowerCase());
  for (const key of keys) {
    if (pieces.some((p) => key.toLowerCase().includes(p))) continue;
    const piece = fragment(key, others);
    if (!piece || [...pieces, piece].join("|").length + start.length + 1 > room) left.push(key);
    else pieces.push(piece);
  }
  return { term: pieces.length ? `${start}${pieces.join("|")}"` : "", left };
}

/** `mods`: every waystone modifier, as in the profile's marks ("monsters deal #% of damage as extra fire"). */
export function stashSearch(profile: MapProfile, wishes: SearchWishes, mods: string[], limit = SEARCH_LIMIT): StashSearch {
  const known = (keys: string[] | undefined) => (keys ?? []).filter((k) => mods.includes(k));
  const terms = [tierTerm(wishes.tier)].filter(Boolean);
  const room = () => limit - terms.join(" ").length - (terms.length ? 1 : 0);
  // The bricks first: what can't be run matters most when room runs out.
  const avoided = [...known(profile.brick), ...(wishes.danger ? known(profile.danger) : [])];
  const avoid = group(avoided, mods, avoided, '"!', room());
  if (avoid.term) terms.push(avoid.term);
  const liked = wishes.wanted ? known(profile.wanted) : [];
  const want = group(liked, mods, liked, '"', room());
  if (want.term) terms.push(want.term);
  return { text: terms.join(" "), left: [...avoid.left, ...want.left] };
}
