<script setup lang="ts">
// What an item is, in a few lines under its name.
import { computed } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { formatDps, weaponDps } from "./damage";
import type { CopiedItem } from "./item";
import { GRADE_COLOURS, type Grade } from "./tier-rules";

const props = defineProps<{
  item: CopiedItem;
  base: string;
  /** Of its modifiers, by the user's rules. */
  grades: (Grade | undefined)[];
  score?: { total: number; label?: string; color?: string };
  showDps: boolean;
}>();

const defences = computed(() => {
  const { armour, evasion, energyShield } = modData.bases[props.base]?.props ?? {};
  return [armour && "Armour", evasion && "Evasion", energyShield && "Energy Shield"].filter(Boolean).join(" / ");
});
/** Passives, its own or anointed: they aren't among its modifiers. */
const passives = computed(() => [...(props.item.allocations ?? []), ...props.item.enchants.filter((line) => line.startsWith("Allocates "))]);

const say = (text: string) => text;
const COUNTS: { grade: Grade; sign: string; one: string; many: string }[] = [
  { grade: "good", sign: "★", one: say("1 good modifier"), many: say("{n} good modifiers") },
  { grade: "fair", sign: "⚠", one: say("1 fair"), many: say("{n} fair") },
  { grade: "low", sign: "⛔", one: say("1 low tier"), many: say("{n} low tiers") },
];
const counts = computed(() => COUNTS.flatMap(({ grade, sign, one, many }) => {
  const n = props.grades.filter((each) => each === grade).length;
  return n ? [{ grade, text: `${sign} ${t(n === 1 ? one : many, { n })}` }] : [];
}));

const dps = computed(() => (props.showDps ? weaponDps(props.item) : undefined));
const kinds = computed(() => {
  if (!dps.value) return [];
  const { physical, elemental, chaos } = dps.value;
  return [
    { name: say("Physical"), value: physical, colour: "#eaf0ea" },
    { name: say("Elemental"), value: elemental, colour: "#e3b457" },
    { name: say("Chaos"), value: chaos, colour: "#c06ad0" },
  ].filter(({ value }) => value);
});
/** Said only when the quality left to add would show. */
const atBest = computed(() => {
  const { physical = 0, physicalAtQ20 = 0 } = dps.value ?? {};
  return physicalAtQ20 - physical >= 0.5 ? formatDps(physicalAtQ20) : "";
});
</script>

<template>
  <p class="kind">
    <template v-if="item.rarity === 'Magic' && base !== item.baseType">{{ t("Base: {base} · ", { base }) }}</template>
    {{ item.itemClass }}<template v-if="defences"> ({{ defences }})</template> · {{ t(item.rarity) }}
    <template v-if="item.itemLevel"> · ilvl {{ item.itemLevel }}</template>
    <strong v-if="item.corrupted"> · {{ t("Corrupted") }}</strong>
    <strong v-if="item.unidentified"> · {{ item.unidentifiedTier ? t("Unidentified (Tier {tier})", { tier: item.unidentifiedTier }) : t("Unidentified") }}</strong>
  </p>
  <p v-for="line in passives" :key="line" class="passive">{{ line }}</p>
  <p v-if="counts.length" class="counts"><b v-for="{ grade, text } in counts" :key="grade" :style="{ color: GRADE_COLOURS[grade] }">{{ text }}</b></p>
  <p v-if="score" :style="{ color: score.color ?? '#9db0b0' }"><b>{{ t("Gear score") }} {{ score.total }}</b><template v-if="score.label"> · {{ t(score.label) }}</template></p>
  <p v-if="dps" class="dps" :title="t('Damage per second of the weapon alone, from the damage and attack speed shown in game (quality and the weapon\'s own mods included).')">
    <b>{{ t("DPS") }} {{ formatDps(dps.total) }}</b>
    <template v-for="{ name, value, colour } in kinds" :key="name"> · {{ t(name) }} <b :style="{ color: colour }">{{ formatDps(value) }}</b></template>
    <small v-if="atBest"> · {{ t("Physical at 20% quality: {dps}", { dps: atBest }) }}</small>
  </p>
</template>

<style scoped>
p { margin: 0.2em 0; }
.kind, .dps { color: #9db0b0; }
.kind { margin-bottom: 0.4em; }
strong { color: #e07a5f; font-weight: normal; }
b { font-weight: 600; }
.dps > b:first-child { color: #eaf0ea; }
small { color: #7a8f92; font-size: 1em; }
.passive { color: var(--current-mods, #8888ff); }
.counts { display: flex; flex-wrap: wrap; gap: 0.2em 0.9em; font-size: 0.9em; }
</style>
