// How the simulator says things: a method's name and picture, whether it works, and where a modifier goes.

import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { freeSlots, type CraftContext } from "./craft-item";
import type { CraftLog } from "./craft-session";
import { currencyById, iconByName } from "./currencies";
import type { MethodStatus } from "./method-status";
import { INSTILLING, type CraftMethod, type ModSide } from "./methods";

const say = (text: string) => text;

/** Colour alone doesn't tell them apart, and neither does the sign. */
export const STATES: Record<MethodStatus["state"], { sign: string; words: string }> = {
  yes: { sign: "✓", words: say("Works on this item") },
  maybe: { sign: "?", words: say("May work: depends on something the copy doesn't say") },
  no: { sign: "✗", words: say("Doesn't work on this item") },
  info: { sign: "i", words: say("Shown for information") },
};

/** The game's, in English. Only this one has a name of ours. */
export const methodName = (name: string) => (name === INSTILLING ? t(name) : name);
/** Many are of one kind and share its picture; these have as many as they have materials. */
const NO_PICTURE = ["desecrate", "reforge"];
export function methodPicture({ name, engine }: CraftMethod): string | undefined {
  if (modData.icons[name]) return iconByName(name);
  return engine.by === "currency" && !NO_PICTURE.includes(engine.currency) ? currencyById(engine.currency).icon : undefined;
}
/** What a method does, a line each. "Armour: +20 to maximum Life": the game's own words, in English, for a type of item. */
export const effectLines = (effect: string): string[] => effect.split("\n").map((line) => {
  const said = t(line);
  const [, of, rest] = (said === line && /^(.*?): (.*)$/.exec(line)) || [];
  return of ? `${t(of)}: ${rest}` : said;
});
export const logWords = ({ text, vars, mod }: CraftLog) => t(text, { ...vars, ...(mod && { mod }) });

const SIDES = {
  prefix: { plain: say("Prefix"), full: say("Prefix, full"), free: say("Prefix, {n} free"), later: say("Prefix, {n} free once Rare") },
  suffix: { plain: say("Suffix"), full: say("Suffix, full"), free: say("Suffix, {n} free"), later: say("Suffix, {n} free once Rare") },
};
/** With an item, how much room it has there. */
export function sideWords(side: ModSide, context?: CraftContext): string {
  if (side === "unknown") return t("Prefix or suffix: not known");
  const free = context && freeSlots(context, side);
  const { plain, full, free: some, later } = SIDES[side];
  if (free === undefined) return t(plain);
  return free ? t(context!.item.rarity === "Magic" ? later : some, { n: free }) : t(full);
}
