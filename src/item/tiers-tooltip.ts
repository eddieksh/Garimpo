// Every tier of a modifier, as the text of a tooltip: this item's marked, the ones too high dimmed.
import { t } from "../i18n/i18n";
import { TOOLTIP_DIM, TOOLTIP_HIGHLIGHT } from "../ui/tooltip";
import type { CopiedItem } from "./item";
import type { ModTier } from "./possible-mods";

export function tiersTooltip(item: CopiedItem, tiers: ModTier[] | undefined, currentTier?: number): string {
  if (!tiers?.length) return "";
  const reach = item.itemLevel ?? 100;
  const row = ({ tier, name, level, text }: ModTier) => {
    const mine = tier === currentTier;
    const tooHigh = level > reach;
    const notes = [mine && t("◀ this item"), tooHigh && t("(needs item level {level})", { level })].filter(Boolean);
    return (mine ? TOOLTIP_HIGHLIGHT : tooHigh ? TOOLTIP_DIM : "") + [`T${tier}  ${name}  (ilvl ${level}):  ${text.split("\n").join(" / ")}`, ...notes].join("  ");
  };
  return [t("All tiers (this item: level {level})", { level: reach }), ...tiers.map(row)].join("\n");
}
