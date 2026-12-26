/**
 * The labels put beside the items on the ground: the icon of a currency and the value in it.
 * Uniques and exceptional bases are then searched on the trade site: their label shows at once,
 * with poe.ninja's estimate for a unique, and gets the lowest price asked when the site answers.
 * An unidentified unique has no estimate: it is searched among those sold unidentified.
 */
import type { UniqueSnapshot } from "../market/unique-prices";
import { baseQueries, exceptionalBases, unidentifiedQuery, uniqueQuery } from "../market/base-prices";
import { t } from "../i18n/i18n";
import { groundPrices } from "./ground-prices";
import { labelsFor, worth, type Label, type Tag, type Units } from "./labels";
import { boxOf, inReadingOrder, samePlace, type Box, type ScreenLine } from "./lines";

export interface GroundContext {
  values: Record<string, number>;
  uniques: UniqueSnapshot | null;
  units: Units;
  bases: Record<string, { itemClass: string }>;
  /** The lowest price asked on the trade site, among what these searches find. */
  lowest: (queries: object[]) => Promise<number | undefined>;
  /** The dearest item stands out, when there are several. */
  best: boolean;
}
interface Found extends Box { name: string; value?: number; /** Which to search first. */ hope?: number; unidentified?: boolean; before?: string; text?: string; queries?: object[] }

/** Labels the items read on the ground; false when there's none. `show` fails once they left the screen. */
export async function showGroundLabels(lines: ScreenLine[], context: GroundContext, show: (labels: Label[]) => Promise<unknown>): Promise<boolean> {
  const exceptional = exceptionalBases(lines, context.bases).map((b): Found => ({ ...b, name: b.base, text: "…", queries: baseQueries(b.base, context.bases[b.base].itemClass) }));
  const priced = groundPrices(lines, context.values, context.uniques, context.units)
    .filter((p) => !exceptional.some((e) => samePlace(e, p)))
    .map(({ value, ...p }): Found => p.unidentified
      ? { ...p, hope: value, text: "…", queries: [unidentifiedQuery(p.name)] }
      : { ...p, value, hope: value, before: p.base ? "≈" : "", queries: p.base ? [uniqueQuery(p.name, p.base)] : undefined });
  const tags = inReadingOrder([...exceptional, ...priced]);
  if (!tags.length) return false;

  const put = () => {
    const labels = labelsFor(tags.map((tag): Tag => {
      const price = tag.value === undefined ? undefined : worth(tag.value, context.units, tag.before);
      const said = price ?? { text: tag.text ?? t("no price") };
      return { of: boxOf(tag), name: tag.name, rank: tag.value, muted: !price, ...said, ...(tag.unidentified && { text: `${t("unidentified")} ${said.text}` }) };
    }), context.best);
    return show(labels).then(() => true, () => false);
  };
  if (!(await put())) return true;

  // The site allows few searches: exceptional bases first, nothing else prices them, then the dearest uniques.
  const searched = tags.filter((tag) => tag.queries).sort((a, b) => (b.hope ?? Infinity) - (a.hope ?? Infinity) || 0);
  for (const name of new Set(searched.map((tag) => tag.name))) {
    const same = searched.filter((tag) => tag.name === name);
    let wait: string | undefined;
    try {
      const value = await context.lowest(same[0].queries!);
      for (const tag of same) Object.assign(tag, value === undefined ? { text: t("no price") } : { value, before: t("min.") });
    } catch (e) {
      wait = /^wait:(\d+)/.exec(String(e))?.[1];
      // The site's limit holds for the others too; the uniques keep their estimate.
      for (const tag of wait ? searched.filter((x) => x.text === "…") : same) tag.text = wait ? t("wait {secs} s", { secs: wait }) : t("search failed");
    }
    if (!(await put()) || wait) break;
  }
  return true;
}
