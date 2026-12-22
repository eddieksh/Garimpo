/**
 * The labels put beside the items on the ground: the icon of a currency and the value in it.
 * Exceptional bases are asked to the trade site, so their label comes first and its price after.
 */
import { t } from "../i18n";
import type { UniqueSnapshot } from "../market/unique-prices";
import { exceptionalBases } from "./base-prices";
import { approxPrice, groundPrices } from "./ground-prices";
import { currencyIcon } from "./listing";
import type { ScreenLine } from "./screen-read";

type Units = Partial<Record<"exalted" | "divine" | "chaos", number>>;
/** As labels.rs reads it, in screen pixels. */
export interface GroundLabel {
  x: number;
  y: number;
  height: number;
  text: string;
  icon?: string;
  /** Shown if the icon can't be loaded. */
  unit?: string;
  muted: boolean;
  best: boolean;
}
export interface GroundContext {
  values: Record<string, number>;
  uniques: UniqueSnapshot | null;
  units: Units;
  bases: Record<string, { itemClass: string }>;
  basePrice: (base: string, itemClass: string) => Promise<number | undefined>;
  /** The dearest item stands out, when there are several. */
  best: boolean;
}

/** A value with its currency's icon. `before`: "≥", "up to"… */
export function priceTag(value: number, units: Units, before = ""): Pick<GroundLabel, "text" | "icon" | "unit"> | undefined {
  const price = approxPrice(value, units);
  return price && { text: `${before}${before && " "}${price.amount}`, icon: currencyIcon(price.currency), unit: price.currency === "divine" ? "div" : "ex" };
}

/** Labels the items read on the ground; false when there's none. `show` fails once the page was touched. */
export async function showGroundLabels(lines: ScreenLine[], context: GroundContext, show: (labels: GroundLabel[], names: string[]) => Promise<unknown>): Promise<boolean> {
  type Tag = { x: number; y: number; width: number; height: number; name: string; value?: number; before?: string; text?: string };
  const exceptional = exceptionalBases(lines, context.bases).map((b): Tag => ({ ...b, name: b.base, text: "…" }));
  const at = new Set(exceptional.map((e) => `${e.x},${e.y}`));
  const priced = groundPrices(lines, context.values, context.uniques, context.units)
    .filter((p) => !at.has(`${p.x},${p.y}`))
    .map((p): Tag => ({ ...p, before: p.upTo ? t("up to") : "" }));
  const tags = [...exceptional, ...priced].sort((a, b) => a.y - b.y || a.x - b.x);
  if (!tags.length) return false;

  const put = () => {
    const known = tags.flatMap((tag) => tag.value ?? []);
    const highest = context.best && known.length > 1 ? Math.max(...known) : undefined;
    const labels = tags.map((tag): GroundLabel => {
      const price = tag.value === undefined ? undefined : priceTag(tag.value, context.units, tag.before);
      return { x: tag.x + tag.width, y: tag.y, height: tag.height, ...(price ?? { text: tag.text ?? t("no price") }), muted: !price, best: tag.value !== undefined && tag.value === highest };
    });
    return show(labels, tags.map((tag) => tag.name)).then(() => true, () => false);
  };
  if (!(await put())) return true;

  for (const base of new Set(exceptional.map((e) => e.name))) {
    const same = exceptional.filter((e) => e.name === base);
    let wait: string | undefined;
    try {
      const value = await context.basePrice(base, context.bases[base].itemClass);
      for (const tag of same) Object.assign(tag, value === undefined ? { text: t("no price") } : { value, before: "≥" });
    } catch (e) {
      wait = /^wait:(\d+)/.exec(String(e))?.[1];
      // The site's limit holds for the other bases too.
      const failed = wait ? exceptional.filter((x) => x.text === "…" && x.value === undefined) : same;
      for (const tag of failed) tag.text = wait ? t("wait {secs} s", { secs: wait }) : t("no price");
    }
    if (!(await put()) || wait) break;
  }
  return true;
}
