// The bases of an item's kind, as the text of a tooltip: what a better one would start from.
import { modData } from "../data/mod-data";
import type { BaseProps } from "../data/game-data";
import { t } from "../i18n/i18n";
import { TOOLTIP_HIGHLIGHT } from "../ui/tooltip";
import { formatDps } from "./damage";
import { baseTiers } from "./pools";

function numbers({ armour, evasion, energyShield, physical, attacksPerSecond, critChance }: BaseProps): string {
  const [least, most] = physical ?? [0, 0];
  return [
    armour && `${armour} Armour`,
    evasion && `${evasion} Evasion`,
    energyShield && `${energyShield} ES`,
    physical && `${least}-${most} Phys`,
    attacksPerSecond && `${attacksPerSecond} APS`,
    critChance && `${critChance}% Crit`,
    physical && attacksPerSecond && `${formatDps(((least + most) / 2) * attacksPerSecond)} ${t("DPS")}`,
  ].filter(Boolean).join(", ");
}

export function baseTooltip(mine: string): string {
  const bases = baseTiers(mine, modData);
  if (!bases.length) return "";
  const rows = bases.map(({ name, base }) => {
    const told = [name, numbers(base.props)].filter(Boolean).join(":  ");
    return name === mine ? `${TOOLTIP_HIGHLIGHT}Lv ${base.level}  ${told}  ${t("◀ this item")}` : `Lv ${base.level}  ${told}`;
  });
  return [t("{n} bases of this type (base values, before quality and mods)", { n: bases.length }), ...rows].join("\n");
}
