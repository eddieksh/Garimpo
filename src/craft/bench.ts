// The item page's workbench: the currencies the user picks, and all they could do to the item shown.

import { computed, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { affixRoom, canBeRare, type CopiedItem } from "../item/item";
import { bloodforgedMods, corruptionFamilies, currentModTiers, desecratedMods, isRelic, possibleMods, weightsEstimated, type ModFamily, type ModTier } from "../item/pools";
import { priceLabel, prices, valueLabel } from "../market/prices";
import { chaosChances, familyChances, familyKey, formatChance, mergeChances, tierShares, type Chances } from "./chances";
import { materialsValue } from "./crafting-cost";
import { AVAILABLE_CURRENCIES, currencyById, defaultGrade, gradesFor, omensFor, reforgeIcon, type CurrencyDef, type CurrencyId, type Grade, type GradeDef } from "./currencies";
import { applyCurrency, combineOutcomes, type CombinedFamily, type CurrencyContext, type CurrencyOutcome, type EssenceOption } from "./currency-rules";

const say = (text: string) => text;
export const NO_RELICS = say("Crafting isn't shown for relics.");
export const NO_BASE = say("Unknown base type.");
export const NONE_APPLIES = say("None of your ticked currencies can be used on this item.");

export interface BenchInput {
  item: CopiedItem;
  /** Picked for each new item, where they can be used. */
  defaults: CurrencyId[];
  /** More than one at a time. */
  several?: boolean;
  chances: boolean;
  /** The currencies in which prices are said. Empty: none is. */
  units: string[];
  /** The user leaves out what may roll. */
  poolHidden: boolean;
}
/** A picked currency. */
export interface Use {
  currency: CurrencyDef;
  grade: Grade;
  outcome: CurrencyOutcome;
}
type SideKey = "prefixes" | "suffixes";
export interface Side {
  key: SideKey;
  kind: "prefix" | "suffix";
  title: string;
  used: number;
  max: number;
  /** What may come; empty where nothing is to be shown. */
  families: (ModFamily | CombinedFamily)[];
  /** Said above them. */
  heading: string;
  /** Something the item has goes for it. */
  costly: boolean;
}
/** A column of odds: of a currency, when more than one may add. `chances` null: they aren't known. */
export interface OddsColumn { id?: CurrencyId; chances: Chances | null }

const SIDES = [
  { key: "prefixes", kind: "prefix", title: say("Prefixes") },
  { key: "suffixes", kind: "suffix", title: say("Suffixes") },
] as const;

export const isFractured = ({ qualifier }: CopiedItem["mods"][number]) => /Fractured/.test(qualifier ?? "");
const tiersFrom = (family: ModFamily | CombinedFamily, id: CurrencyId) => ("tiersBy" in family ? family.tiersBy[id] : undefined);
/** "T1–T4". */
export function span(tiers: ModTier[]): string {
  const [first, last] = [tiers[0], tiers[tiers.length - 1]];
  return first?.tier === last?.tier ? `T${first?.tier}` : `T${first?.tier}–T${last?.tier}`;
}

export type Bench = ReturnType<typeof useBench>;
export function useBench(input: () => BenchInput) {
  const item = computed(() => input().item);
  const relic = computed(() => isRelic(item.value, modData));
  const pool = computed(() => (relic.value ? undefined : possibleMods(item.value, modData)));
  const itemClass = computed(() => pool.value && modData.bases[pool.value.baseName]?.itemClass);
  /** Every tier of each of the item's modifiers. */
  const tiers = computed(() => currentModTiers(item.value, modData));

  // ---- The picks

  const chosen = ref<CurrencyId[]>([]);
  const omens = ref<string[]>([]);
  /** Kept from one item to the next. */
  const wanted = ref<Partial<Record<CurrencyId, Grade>>>({});
  /** The picks are the user's, not those of the options. */
  const byHand = ref(false);

  const around = computed((): CurrencyContext => ({
    itemClass: itemClass.value,
    essences: modData.essences,
    corruptions: pool.value ? corruptionFamilies(pool.value.baseName, modData) : [],
    desecrated: desecratedMods(item.value, modData),
    bloodforged: bloodforgedMods(item.value, modData),
    fresh: item.value.rarity === "Magic" ? possibleMods({ ...item.value, mods: [] }, modData) : undefined,
    modLevels: item.value.mods.map(({ name }, place) => tiers.value[place]?.find((tier) => tier.name === name)?.level),
  }));
  const gradesOf = (id: CurrencyId): GradeDef[] => gradesFor(currencyById(id), itemClass.value) ?? [];
  const gradeOf = (id: CurrencyId): Grade => gradesOf(id).find((grade) => grade.id === wanted.value[id])?.id ?? defaultGrade(currencyById(id));

  /** Why each can't be used on this item. */
  const refusals = computed(() => {
    const why = ({ id }: CurrencyDef) => {
      if (!pool.value) return relic.value ? NO_RELICS : NO_BASE;
      return applyCurrency(item.value, pool.value, id, defaultGrade(currencyById(id)), around.value).error;
    };
    return Object.fromEntries(AVAILABLE_CURRENCIES.map((currency) => [currency.id, why(currency)])) as Partial<Record<CurrencyId, string>>;
  });
  const uses = computed((): Use[] => {
    const from = pool.value;
    if (!from) return [];
    return AVAILABLE_CURRENCIES.filter(({ id }) => chosen.value.includes(id)).map((currency) => {
      const grade = gradeOf(currency.id);
      return { currency, grade, outcome: applyCurrency(item.value, from, currency.id, grade, { ...around.value, omens: omens.value }) };
    });
  });
  const working = computed(() => uses.value.filter(({ outcome }) => !outcome.error));
  const adding = computed(() => working.value.filter(({ outcome }) => outcome.prefixes || outcome.suffixes));

  // The options come anew with every save, the size of the window's too: only what they say counts.
  watch(
    [item, () => input().defaults.join(), () => !!input().several],
    () => {
      const usable = AVAILABLE_CURRENCIES.map(({ id }) => id).filter((id) => input().defaults.includes(id) && !refusals.value[id]);
      const first = usable.includes("exalted") ? ["exalted" as const] : usable.slice(0, 1);
      chosen.value = input().several ? usable : first;
      omens.value = [];
      byHand.value = false;
    },
    { immediate: true },
  );
  const flipped = <T>(list: T[], one: T) => (list.includes(one) ? list.filter((other) => other !== one) : [...list, one]);
  function pick(id: CurrencyId) {
    byHand.value = true;
    chosen.value = input().several || chosen.value.includes(id) ? flipped(chosen.value, id) : [id];
  }
  const pickOmen = (name: string) => { omens.value = flipped(omens.value, name); };
  const pickGrade = (id: CurrencyId, grade: Grade) => { wanted.value = { ...wanted.value, [id]: grade }; };

  // ---- What they add

  /** Something is picked, and nothing of it is of use here. */
  const idle = computed(() => !working.value.length && (chosen.value.length > 0 || (!byHand.value && input().defaults.length > 0)));
  /** Asking for a currency is asking what it adds, even if the user leaves the lists out. */
  const poolShown = computed(() => !input().poolHidden || (byHand.value && chosen.value.length > 0));

  /** With no currency picked: what it would take, and whether something goes for it. */
  function without(full: boolean): Pick<Side, "heading" | "costly"> {
    if (!full) return { heading: t("Can roll"), costly: false };
    if (item.value.rarity === "Normal") return { heading: t("Can roll after an upgrade (Transmutation or Alchemy Orb)"), costly: false };
    if (!canBeRare(item.value)) return { heading: t("Can roll after removing a mod (Orb of Annulment)"), costly: true };
    if (item.value.rarity === "Magic") return { heading: t("Can roll after an upgrade (Regal Orb)"), costly: false };
    return { heading: t("Can roll by replacing a mod (Chaos Orb)"), costly: item.value.rarity === "Rare" };
  }
  const sides = computed((): Side[] => {
    const room = affixRoom(item.value);
    const added = uses.value.length ? combineOutcomes(uses.value.map(({ currency, outcome }) => ({ id: currency.id, outcome }))) : undefined;
    const closed = item.value.corrupted || item.value.sanctified || item.value.mirrored || item.value.rarity === "Unique";
    return SIDES.map((side) => {
      const { used, max } = room[side.key];
      const families = idle.value ? [] : added ? added[side.key] : closed ? [] : pool.value?.[side.key];
      const told = added
        ? { heading: t("Picked currencies can add"), costly: working.value.some(({ outcome }) => outcome[side.key] && outcome.destructive) }
        : without(used >= max);
      return { ...side, used, max, families: families ?? [], ...told };
    });
  });

  // ---- How likely

  /** What an Omen of Erasure keeps the Chaos Orb to. */
  const erased = computed(() => (["Sinistral", "Dextral"] as const).find((hand) => omens.value.includes(`Omen of ${hand} Erasure`)));
  function byChaos(from: Record<SideKey, ModFamily[] | null>, report?: ("prefix" | "suffix")[]) {
    const [prefix, suffix] = sides.value.map(({ key, kind, used, max }) => {
      const spared = erased.value && (erased.value === "Sinistral") !== (kind === "prefix");
      const removable = item.value.mods.filter((mod) => mod.kind === kind && !isFractured(mod)).length;
      return { families: from[key] ?? [], used, max, removable: spared ? 0 : removable };
    });
    return chaosChances({ prefix: prefix!, suffix: suffix! }, report);
  }
  const shownSides = computed(() => sides.value.filter(({ families }) => families.length));
  const hasRoom = ({ used, max }: Side) => used < max;
  const all = (of: Side[]) => of.flatMap(({ families }) => families);

  function oddsOf({ currency: { id }, outcome }: Use): Chances | null {
    // The game says nothing of how often an abyssal modifier comes.
    if (id === "desecrate") return null;
    if (id === "chaos") return byChaos(outcome);
    return familyChances(all(shownSides.value).flatMap((family) => {
      const own = tiersFrom(family, id);
      return own?.length ? [{ ...family, tiers: own }] : [];
    }));
  }
  /** With none picked. A Rare item's full side takes a Chaos Orb, and the other an Exalted Orb. */
  function oddsAlone(): Chances | null {
    const from = pool.value;
    if (item.value.rarity !== "Rare" || !from) return familyChances(all(shownSides.value));
    const full = shownSides.value.filter((side) => !hasRoom(side)).map(({ kind }) => kind);
    return mergeChances(familyChances(all(shownSides.value.filter(hasRoom))), full.length ? byChaos(from, full) : null);
  }
  const odds = computed((): OddsColumn[] => {
    const known = input().chances;
    if (adding.value.length > 1) return adding.value.map((use) => ({ id: use.currency.id, chances: known ? oddsOf(use) : null }));
    const chances = known ? (adding.value[0] ? oddsOf(adding.value[0]) : oddsAlone()) : null;
    return chances ? [{ chances }] : [];
  });
  /** What a column says of a family: nothing, where its currency can't add it. */
  function told({ id, chances }: OddsColumn, family: ModFamily | CombinedFamily): { able: boolean; text: string; known: boolean } {
    const able = !id || !!tiersFrom(family, id)?.length;
    if (!able || !chances) return { able, text: "", known: false };
    const { chance, partial } = chances.families.get(familyKey(family)) ?? {};
    return { able, text: chance === undefined ? "?" : `${partial ? "≥ " : ""}${formatChance(chance)}`, known: chance !== undefined };
  }
  /** How the odds were found, for every family's tooltip. */
  const oddsNote = computed(() => {
    const many = adding.value.length > 1;
    if (!input().chances || !odds.value.length) return "";
    const mixed = !adding.value.length && item.value.rarity === "Rare" && new Set(shownSides.value.map(hasRoom)).size > 1;
    return [
      many ? t("Chance when each picked currency adds one modifier (experimental, from poe2db's weights).") : t("Chance when one modifier is added (experimental, from poe2db's weights)."),
      mixed && t("Side with room: chance with an Exalted Orb. Full side: chance with a Chaos Orb (it removes a mod first)."),
      pool.value && weightsEstimated(pool.value.baseName, modData) && t("poe2db has no weights for this item class: estimated from the same mods on other items."),
      odds.value.some(({ chances }) => chances?.incomplete) && t("Some modifiers have no known weight (?): the other chances are a little too high."),
    ].filter(Boolean).join("\n");
  });
  /** The odds of its tiers, once it is this family. */
  function tierOdds(family: ModFamily): string {
    const shares = odds.value.length === 1 && !odds.value[0]!.id ? tierShares(family) : new Map<number, number>();
    if (!shares.size) return "";
    const each = family.tiers.map(({ tier }) => `T${tier} ${shares.has(tier) ? formatChance(shares.get(tier)!) : "?"}`);
    return `${t("Tier odds within this mod:")} ${each.join(" · ")}`;
  }

  // ---- What they take away, or lock

  const removers = computed(() => item.value.mods.map((_, place) =>
    working.value.filter(({ outcome }) => outcome.removable?.includes(place)).map(({ currency, outcome }) => ({ name: t(currency.name), chance: outcome.removeChance }))));
  const locks = computed(() => item.value.mods.map((_, place) =>
    working.value.filter(({ outcome }) => outcome.fracturable?.includes(place)).reduce<number | undefined>((last, { outcome }) => outcome.fractureChance ?? last, undefined)));

  // ---- In words

  const iconOf = (id: CurrencyId) => (id === "reforge" ? reforgeIcon(itemClass.value) : undefined) ?? currencyById(id).icon;
  /** Its name, and its grade unless it is the usual one. */
  function named({ currency, grade }: Use): string {
    if (grade === defaultGrade(currency)) return t(currency.name);
    return `${t(currency.name)} (${t(currency.grades?.find(({ id }) => id === grade)?.label ?? grade)})`;
  }
  /** What each of those that add on a side does for a family. */
  function addedBy(family: ModFamily | CombinedFamily, { key }: Side): string {
    if (!("by" in family)) return "";
    const lines = working.value.filter(({ outcome }) => outcome[key]).map((use) => {
      const own = tiersFrom(family, use.currency.id);
      const { minLevel } = use.outcome;
      return `  ${named(use)}: ${own?.length ? span(own) : minLevel ? t("can't add (no tier of level {level}+)", { level: minLevel }) : t("can't add (not in its pool)")}`;
    });
    return [t("Can be added by:"), ...lines].join("\n");
  }

  // ---- What they cost

  const priceOf = (name: string) => (input().units.length ? priceLabel(name, input().units) : "");
  const activeOmens = ({ currency }: Use) => omensFor(currency.id, itemClass.value).filter(({ name }) => omens.value.includes(name));
  /** The item a use takes, as the market calls it. */
  function materialOf({ currency, grade, outcome }: Use): string {
    const own = outcome.bone?.name ?? outcome.materials?.[0]?.name;
    if (own) return own;
    return grade === "greater" || grade === "perfect" ? `${grade === "greater" ? "Greater" : "Perfect"} ${currency.name}` : currency.name;
  }
  /** With its omens; "" when one of the prices isn't known. */
  function costOf(use: Use, material = materialOf(use)): string {
    if (!input().units.length) return "";
    const value = materialsValue([material, ...activeOmens(use).map(({ name }) => name)].map((name) => ({ name, count: 1 })), prices.snapshot?.values);
    return value === undefined ? "" : valueLabel(value, input().units);
  }
  const promised = computed((): EssenceOption[] => working.value.flatMap(({ outcome }) => outcome.essences ?? []));
  function costOfPromised({ name, category = "essence" }: EssenceOption): string {
    const use = uses.value.find(({ currency }) => currency.id === category);
    return use && activeOmens(use).length ? costOf(use, name) : priceOf(name);
  }
  const enchantments = computed(() => working.value.find(({ outcome }) => outcome.enchants)?.outcome.enchants ?? []);

  return {
    item, relic, pool, itemClass, tiers,
    chosen, omens, uses, adding, refusals, idle, poolShown, pick, pickOmen, pickGrade, gradesOf, gradeOf,
    sides, odds, told, oddsNote, tierOdds, addedBy, removers, locks, promised, enchantments,
    iconOf, priceOf, materialOf, activeOmens, costOf, costOfPromised,
  };
}

/** All of it as text, for the report of a problem. */
export function describeBench(bench: Bench): string {
  const { rarity, name, baseType, itemClass, itemLevel, mods, ...item } = bench.item.value;
  const states = (["corrupted", "sanctified", "mirrored"] as const).filter((state) => item[state]);
  const refused = Object.entries(bench.refusals.value).filter(([, why]) => why).map(([id, why]) => `${id} (${why})`);
  const lines = [
    `item: ${rarity} ${[name, baseType].filter(Boolean).join(", ")} (${itemClass}, level ${itemLevel ?? "?"}) ${states.join(" ")}`,
    `base: ${bench.pool.value?.baseName ?? "not found"}`,
    `picked: ${bench.uses.value.map(({ currency, grade, outcome }) => `${currency.id}/${grade}${outcome.error ? ` refused: ${outcome.error}` : ""}`).join(", ") || "nothing"}`,
    `omens: ${bench.omens.value.join(", ") || "none"}`,
    `of no use here: ${refused.join("; ") || "none"}`,
  ];
  if (bench.idle.value) lines.push("no picked currency works on it");
  for (const { title, kind, used, max, families } of bench.sides.value) {
    lines.push(`${title} ${used}/${max}`);
    mods.forEach((mod, place) => {
      if (mod.kind === kind) lines.push(`  has ${mod.lines.join(" / ")} [${[mod.qualifier, mod.name].filter(Boolean).join(" ")} T${mod.tier ?? "?"} of ${bench.tiers.value[place]?.length ?? "?"}]`);
    });
    for (const family of families) {
      const chances = bench.odds.value.map((column) => `${column.id ?? ""} ${bench.told(column, family).text || "-"}`.trim());
      lines.push(`  may get ${family.tiers[0]?.text ?? family.type} ${chances.join(", ")}: ${family.tiers.map(({ tier, level, weight }) => `T${tier} (level ${level}, weight ${weight ?? "?"})`).join(" ")}`);
    }
  }
  return lines.join("\n");
}
