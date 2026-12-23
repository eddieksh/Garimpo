<script setup lang="ts">
// The prefixes of an item, or its suffixes: those it has, the user's rule on each, and what it could get.
import { computed, ref, watch } from "vue";
import { span, isFractured, type Bench, type Side } from "../craft/bench";
import { formatChance } from "../craft/chances";
import { t } from "../i18n/i18n";
import GameTerms from "./GameTerms.vue";
import type { CopiedItem } from "./item";
import type { ModFamily } from "./pools";
import TierMarks from "./TierMarks.vue";
import { defaultScope, rangeLabel, ruleFor, withRule, type Grade, type ItemRules, type RuleMode, type RuleRanges } from "./tier-rules";
import { tiersTooltip } from "./tiers-tooltip";

const props = defineProps<{
  bench: Bench;
  side: Side;
  /** By modifier of the item: the name of its rule, its mark and its points. None without the item check. */
  rules?: ItemRules;
  types: (string | undefined)[];
  grades: (Grade | undefined)[];
  points: (number | undefined)[];
}>();
const emit = defineEmits<{ rules: [rules: ItemRules]; layout: [] }>();

const { item, tiers, adding, odds, told, oddsNote, tierOdds, addedBy, removers, locks, iconOf } = props.bench;
type Mod = CopiedItem["mods"][number];

const free = computed(() => props.side.max - props.side.used);
const own = computed(() => item.value.mods.map((mod, place) => ({ mod, place })).filter(({ mod }) => mod.kind === props.side.kind));
/** One of the picks takes whichever comes: the odds of each have a column. */
const atRandom = computed(() => locks.value.some((chance) => chance !== undefined) || removers.value.flat().some(({ chance }) => chance !== undefined));
const lossOf = (place: number) => [...new Set(removers.value[place]!.flatMap(({ chance }) => (chance === undefined ? [] : [formatChance(chance)])))].join(" / ");

// ---- The user's rule

/** The modifier whose rule is open, and the items it is for: "" for all. */
const open = ref<number>();
const scope = ref("");
watch(item, () => { open.value = undefined; });
const ruled = (place: number) => props.rules && props.types[place];
function toggle(place: number) {
  const type = ruled(place);
  if (!type) return;
  const { mode, rules } = props.rules!;
  const { itemClass } = item.value;
  const own = rules.some((rule) => rule.type === type && rule.itemClass === itemClass);
  open.value = open.value === place ? undefined : place;
  scope.value = mode === "exceptions" ? (own ? itemClass : "") : defaultScope(mode, itemClass);
  emit("layout");
}
const openRule = computed(() => props.rules?.rules.find(({ type, itemClass }) => type === props.types[open.value ?? -1] && itemClass === scope.value));
/** A rule for all where each type has its own, or the other way round, needs both kinds. */
const nextMode = computed((): RuleMode => {
  const mode = props.rules?.mode ?? "global";
  return mode !== "exceptions" && (mode === "perType") !== !!scope.value ? "exceptions" : mode;
});
const scopeNote = computed(() =>
  nextMode.value === props.rules?.mode
    ? t("Where this rule applies: every item, or only this item type.")
    : t("Setting a mark here switches the item check to \"Global, with exceptions by item type\" (Options → Item check)."));
function save(place: number, ranges: RuleRanges) {
  emit("rules", { ...withRule(props.rules!, props.types[place]!, scope.value, ranges), mode: nextMode.value });
}
function ruleText(place: number): string {
  const rule = ruleFor(props.rules, props.types[place]!, item.value.itemClass);
  const signs = [["★", rule?.good], ["⚠", rule?.fair], ["⛔", rule?.low]] as const;
  const parts = signs.flatMap(([sign, range]) => (range ? [`${sign} ${rangeLabel(range)}`] : []));
  return parts.length ? t("Your rule: {rule}. Click to change it.", { rule: parts.join(" · ") }) : t("Click to mark which tiers of this modifier are wanted, fair or too low for your build.");
}

// ---- Tooltips

const paragraphs = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join("\n\n");
function aboutMod(mod: Mod, place: number): string {
  const gone = removers.value[place]!;
  const locked = locks.value[place];
  return paragraphs(
    tiersTooltip(item.value, tiers.value[place], mod.tier),
    isFractured(mod) && t("Fractured: no currency can remove or change this modifier."),
    gone.length > 0 && t("Can be removed by: {currencies}", { currencies: gone.map(({ name, chance }) => (chance === undefined ? name : `${name} (${formatChance(chance)})`)).join(", ") }),
    locked !== undefined && t("Chance to be fractured: {chance}", { chance: formatChance(locked) }),
    ruled(place) && ruleText(place),
  );
}
function aboutFamily(family: ModFamily): string {
  return paragraphs(
    tiersTooltip(item.value, family.allTiers),
    family.abyssal && (family.lord ? t("Abyssal modifier ({lord}): only from desecration", { lord: family.lord }) : t("Abyssal modifier: only from desecration")),
    addedBy(family, props.side),
    tierOdds(family),
    oddsNote.value,
  );
}
/** All that a bone adds is desecrated. */
const allDesecrated = computed(() => adding.value.length === 1 && adding.value[0]!.currency.id === "desecrate");
</script>

<template>
  <section>
    <h3>
      {{ t(side.title) }} {{ side.used }}/{{ side.max }}
      <small v-if="free > 0" class="free">{{ free === 1 ? t("1 free") : t("{n} free", { n: free }) }}</small>
      <small v-else>{{ t("full") }}</small>
    </h3>
    <ul>
      <template v-for="{ mod, place } in own" :key="place">
        <li
          tabindex="0" :role="ruled(place) ? 'button' : undefined" :title="aboutMod(mod, place)" :class="['has', grades[place], { ruled: ruled(place), open: open === place, going: removers[place]!.length, fractured: isFractured(mod) }]"
          @click="toggle(place)" @keydown.enter="toggle(place)"
        >
          <span class="tier">T{{ mod.tier }}<i v-if="tiers[place]">/{{ tiers[place]!.length }}</i></span>
          <span v-if="atRandom" class="odds">
            <b v-if="lossOf(place)" class="loss">{{ lossOf(place) }}</b>
            <b v-if="locks[place] !== undefined" class="lock">{{ formatChance(locks[place]!) }}</b>
          </span>
          <span class="text">
            <span v-for="line in mod.lines" :key="line"><GameTerms :text="line" /></span>
            <em v-if="isFractured(mod)">◈ {{ t("Fractured") }}</em>
          </span>
          <span v-if="points[place] !== undefined" class="points" :title="t('Gear score points of this tier')">{{ t("{n} pts", { n: points[place]! }) }}</span>
        </li>
        <li v-if="open === place" class="rule">
          <select v-model="scope" :title="scopeNote">
            <option value="">{{ t("Every item") }}</option>
            <option :value="item.itemClass">{{ t("Only {type}", { type: item.itemClass }) }}</option>
          </select>
          <TierMarks :ranges="openRule" :tiers="tiers[place]?.length ?? mod.tier ?? 1" @change="(ranges) => save(place, ranges)" />
        </li>
      </template>
    </ul>
    <template v-if="side.families.length">
      <h4 :class="{ costly: side.costly }">{{ side.heading }} ({{ side.families.length }}):</h4>
      <ul>
        <li v-for="family in side.families" :key="family.type" tabindex="0" :title="aboutFamily(family)">
          <span class="tier">{{ span(family.tiers) }}</span>
          <template v-for="column in odds" :key="column.id ?? ''">
            <span v-if="column.id" class="by" :class="{ wide: column.chances }">
              <img v-if="told(column, family).able" :src="iconOf(column.id)" alt="" />
              <b :class="{ unknown: !told(column, family).known }">{{ told(column, family).text }}</b>
            </span>
            <span v-else class="odds"><b :class="{ unknown: !told(column, family).known }">{{ told(column, family).text }}</b></span>
          </template>
          <span class="text" :class="{ abyssal: family.abyssal || allDesecrated }">
            <span v-for="(line, row) in family.tiers[0]!.text.split('\n')" :key="line">{{ family.abyssal && !row ? "◆ " : "" }}{{ line }}</span>
          </span>
        </li>
      </ul>
    </template>
  </section>
</template>

<style scoped>
h3 { margin: 0.6em 0 0.25em; padding-bottom: 0.15em; border-bottom: 1px solid #2b3d42; font-size: 0.95em; }
h3 small { margin-left: 0.3em; color: #9db0b0; font-size: 0.85em; font-weight: normal; }
h3 .free { color: #7bc67b; }
h4 { margin: 0.35em 0 0.15em; color: var(--can-roll, #7bc67b); font-size: 0.85em; font-weight: normal; }
h4.costly { color: var(--destructive, #e05a4f); }

ul { margin: 0; padding: 0; list-style: none; }
/* No wider than its text: its tooltip is only there. */
li { display: flex; gap: 0.45em; width: fit-content; max-width: 100%; margin-bottom: 0.15em; }
.tier, .odds, .by { flex: none; padding-top: 0.1em; font-size: 0.85em; }
.tier { min-width: 3.6em; color: #9db0b0; }
.tier i { font-style: normal; opacity: 0.5; }
b { font-weight: normal; color: #e0a84a; }
b.unknown { color: #55717a; }
.odds { display: flex; justify-content: flex-end; gap: 0.4em; min-width: 3.4em; }
.by { display: flex; align-items: flex-start; width: 1.4em; }
.by.wide { width: 5.4em; justify-content: space-between; margin-right: 0.4em; }
.by img { width: 1.35em; height: 1.35em; }
.text { display: flex; flex-direction: column; color: var(--possible-mods, #c0cdca); }
.text.abyssal { color: #b48ae0; }

.has .text { color: var(--current-mods, #8888ff); }
.has.good .text { color: #8fd6a8; }
.has.fair .text { color: #f0a65a; }
.has.low .text { color: #ff7a6b; }
.has.fractured .text, .lock { color: #c4ab72; }
/* What goes is said above all the rest. */
.has.going .text { color: var(--destructive, #e05a4f); text-decoration: var(--removed-line, line-through); }
.loss { color: var(--destructive, #e05a4f); }
em { width: fit-content; padding: 0 0.3rem; border: 1px solid #7a6638; border-radius: 3px; background: #2a2317; color: #e2c98c; font-size: 0.75em; font-style: normal; }
.has:has(.points) { width: 100%; }
.points { flex: none; margin-left: auto; padding-left: 1em; color: #8fc8e8; font-size: 0.75em; font-weight: 600; }

.ruled { border-radius: 3px; cursor: pointer; }
.ruled:hover, .ruled.open { background: rgb(255 255 255 / 0.05); }
.rule { flex-wrap: wrap; align-items: center; margin: 0.1rem 0 0.4rem 3.6em; padding: 0.3rem 0.45rem; border: 1px solid #2b3d42; border-radius: 4px; background: #152326; font-size: 0.85em; }
select { border: 1px solid #2b3d42; border-radius: 3px; background: #101c1f; color: #eaf0ea; font: inherit; }
</style>
