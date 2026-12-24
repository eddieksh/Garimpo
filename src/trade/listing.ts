// An offer in words: its currency, its age, and what went wrong when there is none.

import { CDN, CURRENCIES } from "../craft/currencies";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";

/** As players say them, by the trade site's id. `full`: the game's name, for the icon of those not crafted with here. */
const SAID: Record<string, { short: string; full?: string }> = {
  transmute: { short: "Transmute" },
  aug: { short: "Aug" },
  regal: { short: "Regal" },
  alch: { short: "Alch" },
  chance: { short: "Chance" },
  exalted: { short: "Exalted" },
  "greater-exalted": { short: "Greater Exalted", full: "Greater Exalted Orb" },
  "perfect-exalted": { short: "Perfect Exalted", full: "Perfect Exalted Orb" },
  chaos: { short: "Chaos" },
  "greater-chaos": { short: "Greater Chaos", full: "Greater Chaos Orb" },
  "perfect-chaos": { short: "Perfect Chaos", full: "Perfect Chaos Orb" },
  annul: { short: "Annul" },
  vaal: { short: "Vaal" },
  divine: { short: "Divine" },
  mirror: { short: "Mirror", full: "Mirror of Kalandra" },
};
export const currencyName = (id: string): string => SAID[id]?.short ?? id;
export function currencyIcon(id: string): string | undefined {
  const crafted = CURRENCIES.find((currency) => currency.id === id)?.icon;
  const file = modData.icons?.[SAID[id]?.full ?? ""];
  return crafted ?? (file && CDN + file);
}

/** "47 min", "5 h", "3 d": in days from the second one. "" when the site doesn't say. */
export function age(listed: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(listed)) / 60_000));
  if (Number.isNaN(minutes)) return "";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return minutes < 48 * 60 ? `${hours} h` : `${Math.round(minutes / 1440)} d`;
}

/** Why a trip to a hideout wasn't made: Garimpo's own sentences as they are, the rest as the reason. */
export function tripError(error: unknown): string {
  const told = String(error);
  if (told.startsWith("wait:")) return errorText(told);
  return /^[A-Z]/.test(told) ? t(told) : t("The trip wasn't made: {error}", { error: told });
}
/** "wait:30" is Garimpo's own: it keeps to the site's limit, and asks nothing before then. */
export function errorText(error: unknown): string {
  const [, secs] = /^wait:(\d+)/.exec(String(error)) ?? [];
  return secs ? t("The trade site limits searches: try again in {secs} s.", { secs }) : t("Prices unavailable: {error}", { error: String(error) });
}
