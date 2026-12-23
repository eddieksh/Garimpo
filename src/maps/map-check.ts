// Is this map safe for the build? Each build has a profile: three lists of stats, by their text
// without numbers. A stat found in one of them is a warning, or a good sign, on every waystone.

import type { CopiedItem, ModKind } from "../item/item";
import { statKey } from "../item/stat-text";
import type { MapCheck, MapProfile } from "../options/settings";

/** brick: this build can't do it · danger: it can, with care · wanted: worth running. */
export const MARKS = ["danger", "brick", "wanted"] as const;
export type Mark = (typeof MARKS)[number];

export interface MapLine {
  text: string;
  /** What the profile's lists hold. */
  key: string;
  kind: ModKind;
  mark?: Mark;
}

export const isMapItem = (item: CopiedItem) => /^(Waystone|Tablet)s?$/.test(item.itemClass);

const EMPTY: MapProfile = { name: "Default", brick: [], danger: [], wanted: [] };
export const activeProfile = (check: MapCheck): MapProfile => check.profiles[check.active] ?? check.profiles[0] ?? EMPTY;

const listOf = (profile: MapProfile, mark: Mark) => profile[mark] ?? [];
export const markOf = (profile: MapProfile, key: string) => MARKS.find((mark) => listOf(profile, mark).includes(key));
export const markCount = (profile: MapProfile) => MARKS.reduce((n, mark) => n + listOf(profile, mark).length, 0);

/** The next one when a line is clicked; after the last, none. */
export const nextMark = (mark?: Mark): Mark | undefined => MARKS[mark ? MARKS.indexOf(mark) + 1 : 0];

/** A copy of the profile where this stat has this mark only, or none. */
export function withMark(profile: MapProfile, key: string, mark: Mark | undefined): MapProfile {
  const lists = MARKS.map((m) => [m, [...listOf(profile, m).filter((k) => k !== key), ...(m === mark ? [key] : [])]]);
  return { ...profile, ...Object.fromEntries(lists) };
}

/** A copy of the settings where this is the profile in use. */
export function withProfile(check: MapCheck, profile: MapProfile): MapCheck {
  const used = Math.min(check.active, Math.max(0, check.profiles.length - 1));
  return { ...check, profiles: check.profiles.length ? check.profiles.map((p, i) => (i === used ? profile : p)) : [profile] };
}

/** What the game writes after a stat, that isn't part of it. */
const AFTER = /\s*(?:[—–-] Unscalable Value|\((?:implicit|enchant|rune|desecrated|fractured)\))$/;
/** "(Evasive monsters have more Evasion)": explains the line above. "(5-8)% …" is a stat. */
const isReminder = (line: string) => /^\([^\d+-].*\)$/.test(line);

export function mapLines(item: CopiedItem, profile: MapProfile): MapLine[] {
  const written = [
    ...item.mods.flatMap(({ kind, lines }) => lines.map((line) => ({ kind, line }))),
    ...item.enchants.map((line) => ({ kind: "other" as const, line })),
  ];
  return written.filter(({ line }) => !isReminder(line.trim())).map(({ kind, line }) => {
    const text = line.replace(AFTER, "");
    const key = statKey(text);
    return { text, key, kind, mark: markOf(profile, key) };
  });
}

/** The waystone's own figures: pack size, rarity, revives… */
export function mapSummary(item: CopiedItem): { label: string; value: string }[] {
  return (item.properties ?? []).flatMap((line) => {
    const colon = line.indexOf(": ");
    return colon < 0 ? [] : [{ label: line.slice(0, colon), value: line.slice(colon + 2).replace(" (augmented)", "").trim() }];
  });
}

export interface MapStat { key: string; text: string; group: "waystone" | "tablet" }

/** Every stat a waystone or a tablet can have, to choose from in the options: waystones first, by name. */
export function mapModTexts(data: { mods: { domain: string; text: string }[] }): MapStat[] {
  const stats = new Map<string, MapStat>();
  for (const [domain, group] of [["area", "waystone"], ["tablet", "tablet"]] as const) {
    const own: MapStat[] = [];
    for (const text of data.mods.filter((m) => m.domain === domain).flatMap((m) => m.text.split("\n"))) {
      const key = statKey(text);
      if (stats.has(key) || own.some((s) => s.key === key)) continue;
      own.push({ key, group, text: text.replace(/[+-]?(?:\([\d.-]+\)|\d[\d.]*(?:-\d[\d.]*)?)/g, "#") });
    }
    for (const stat of own.sort((a, b) => a.text.localeCompare(b.text))) stats.set(stat.key, stat);
  }
  return [...stats.values()];
}
