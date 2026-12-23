<script setup lang="ts">
// The tiers a build wants of each modifier: for every item, or for one type. The same as a click on a tier in the overlay.
import { computed, ref, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import TierMarks from "../item/TierMarks.vue";
import { NO_RULES, rangeLabel, ruleClasses, ruleFamilies, withRule, type ItemRules, type RuleMode, type RuleRanges } from "../item/tier-rules";
import { activeProfile, withProfile } from "../maps/map-check";
import { remembered } from "../shell/remembered";
import type { Changes } from "./changes";
import { DEFAULT_LEVELS } from "./score-levels";
import type { Settings } from "./settings";

const props = defineProps<{ settings: Settings }>();
const emit = defineEmits<{ save: [changes: Changes<Settings>] }>();
const say = (text: string) => text;

const profile = computed(() => activeProfile(props.settings.mapCheck));
const rules = computed(() => profile.value.items ?? NO_RULES);
const save = (items: ItemRules, more: Changes<Settings> = {}) =>
  emit("save", { ...more, mapCheck: { profiles: withProfile(props.settings.mapCheck, { ...profile.value, items }).profiles } });

const MODES: { id: RuleMode; label: string; help: string }[] = [
  { id: "global", label: say("Global"), help: say("One rule per modifier, for every item.") },
  { id: "exceptions", label: say("Global, with exceptions by item type"), help: say("One rule per modifier, and other tiers for some item types (life on helmets…).") },
  { id: "perType", label: say("By item type"), help: say("Separate rules for each item type: helmets, gloves, bows…") },
];
const classes = ruleClasses(modData);
/** The type of item whose rules are in sight; "": those for every one. */
const type = remembered("items.scope", "");
watch(() => rules.value.mode, (mode) => {
  if (mode === "global") type.value = "";
  if (mode === "perType") type.value ||= classes[0] ?? "";
}, { immediate: true });

const search = remembered("items.search", "");
const onlyRuled = remembered("items.onlyRuled", false);
const ruled = computed(() => rules.value.rules.filter(({ itemClass }) => itemClass === type.value));
const rows = computed(() => {
  const words = search.value.toLowerCase().split(/\s+/);
  const own = new Map(ruled.value.map((rule) => [rule.type, rule]));
  const forAll = new Map(rules.value.mode === "exceptions" && type.value ? rules.value.rules.filter(({ itemClass }) => !itemClass).map((rule) => [rule.type, rule]) : []);
  return ruleFamilies(modData)
    .filter((family) => (!type.value || family.classes.includes(type.value)) && (!onlyRuled.value || own.has(family.type)))
    .filter(({ text }) => words.every((word) => text.toLowerCase().includes(word)))
    .map((family) => ({ family, rule: own.get(family.type), general: own.has(family.type) ? undefined : forAll.get(family.type) }));
});

const SIGNS = [["good", "★"], ["fair", "⚠"], ["low", "⛔"]] as const;
function inWords(rule: RuleRanges): string {
  const tiers = SIGNS.flatMap(([grade, sign]) => { const range = rule[grade]; return range ? [`${sign} ${rangeLabel(range)}`] : []; });
  return [...tiers, ...(rule.score == null ? [] : [t("{n} pts", { n: rule.score })])].join(" · ");
}
/** Two modifiers can have the same text: they are told apart by where they are. */
const where = (list: string[]) => (list.length > 3 ? `${list.slice(0, 3).join(", ")}… (${list.length})` : list.join(", "));

/** Asked again before it is done: there is no way back. */
const asking = ref<"points" | "all">();
function forget() {
  if (asking.value === "all") save({ ...rules.value, rules: [] });
  else {
    const marked = rules.value.rules.filter(({ good, fair, low }) => good || fair || low);
    save({ ...rules.value, rules: marked.map(({ score: _score, scores: _scores, ...marks }) => marks) }, { itemCheck: { levels: DEFAULT_LEVELS } });
  }
  asking.value = undefined;
}
</script>

<template>
  <div class="rules">
    <p class="line">
      {{ t("Profile") }}
      <select :value="Math.min(settings.mapCheck.active, settings.mapCheck.profiles.length - 1)" @change="emit('save', { mapCheck: { active: Number(($event.target as HTMLSelectElement).value) } })">
        <option v-for="({ name }, place) in settings.mapCheck.profiles" :key="place" :value="place">{{ name }}</option>
      </select>
      <small>{{ t("Create, copy or rename profiles in Build profiles.") }}</small>
    </p>
    <label v-for="{ id, label, help } in MODES" :key="id" class="mode">
      <input type="radio" name="rule-mode" :checked="rules.mode === id" @change="save({ ...rules, mode: id })" />
      <span>{{ t(label) }} <small>{{ t(help) }}</small></span>
    </label>

    <p class="line">
      <template v-if="rules.mode !== 'global'">
        {{ t("Rules for") }}
        <select v-model="type">
          <option v-if="rules.mode === 'exceptions'" value="">{{ t("Every item (global rules)") }}</option>
          <option v-for="name in classes" :key="name">{{ name }}</option>
        </select>
      </template>
      <input v-model="search" type="search" :placeholder="t('Search a modifier…')" />
      <label><input v-model="onlyRuled" type="checkbox" /> {{ t("Only with a rule") }}</label>
      <small>{{ t("{n} rules", { n: ruled.length }) }}</small>
    </p>
    <p v-if="rules.mode === 'exceptions' && type"><small>{{ t("Rules for {type} replace the global ones on that item type. Without one, the global rule applies (shown greyed).", { type }) }}</small></p>

    <div v-if="asking" class="ask" role="alert">
      <p v-if="asking === 'points'">⚠ {{ t("This removes the points you typed on every modifier of the profile \"{name}\" (back to 100 for T1, 90 for T2…) and sets the verdicts back to 300 / 420. Your tier marks (★ ⚠ ⛔) are kept. It can't be undone.", { name: profile.name }) }}</p>
      <p v-else>⚠ {{ t("This removes every rule of the profile \"{name}\": all the tier marks (★ ⚠ ⛔) and the points you typed, on every item type. It can't be undone.", { name: profile.name }) }}</p>
      <button type="button" class="danger" @click="forget">{{ asking === "points" ? t("Yes, back to the default points") : t("Yes, remove everything") }}</button>
      <button type="button" @click="asking = undefined">{{ t("Cancel") }}</button>
    </div>
    <p v-else class="line">
      <button type="button" :title="t('Points back to 100 for T1, 90 for T2… and verdicts back to 300 / 420. Tier marks (★ ⚠ ⛔) are kept.')" @click="asking = 'points'">{{ t("Default points") }}</button>
      <button type="button" class="danger" :disabled="!rules.rules.length" @click="asking = 'all'">{{ t("Clear all") }}</button>
    </p>

    <div class="list">
      <div v-for="{ family, rule, general } in rows" :key="family.type" class="row" :class="{ ruled: rule }">
        <span class="text" :title="`${t('{n} tiers at most', { n: family.tiers })}\n${family.classes.join(', ')}`">
          {{ family.text }} <small>{{ family.kind === "prefix" ? t("prefix") : t("suffix") }}<template v-if="!type"> · {{ where(family.classes) }}</template></small>
        </span>
        <small v-if="general" :title="t('The global rule applies here, until you set one for this item type.')">{{ t("global: {rule}", { rule: inWords(general) }) }}</small>
        <TierMarks :ranges="rule" :tiers="family.tiers" @change="(ranges) => save(withRule(rules, family.type, type, ranges))" />
      </div>
      <p v-if="!rows.length"><small>{{ t("No modifier matches.") }}</small></p>
    </div>
  </div>
</template>

<style scoped>
.rules { color: #c0cdca; }
small { font-size: 0.85em; color: #84989a; }
.line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin: 0.6rem 0; }
.mode { display: flex; gap: 0.5rem; padding: 0.15rem 0; cursor: pointer; }
select, [type="search"], button { padding: 0.25rem 0.6rem; font: inherit; color: #eaf0ea; background: #17262a; border: 1px solid #2b3d42; border-radius: 4px; }
[type="search"] { width: 15rem; }
button { cursor: pointer; }
button:disabled { opacity: 0.4; cursor: default; }
.danger { color: #ff8a8a; border-color: #7a2a30; }
.ask { margin: 0.6rem 0; padding: 0.6rem 0.8rem; color: #ffb3b3; background: #2a1518; border: 1px solid #7a2a30; border-radius: 6px; }
.ask p { margin: 0 0 0.5rem; }
.ask button + button { margin-left: 0.5rem; }
.list { max-height: max(18rem, 65vh); overflow-y: auto; border-top: 1px solid #203236; }
/* The text is read first; a narrow window has its marks below. */
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.8rem; padding: 0.4rem 0.5rem; border-bottom: 1px solid #203236; }
.row.ruled { background: #14282340; box-shadow: inset 2px 0 #2fd6a6; }
.text { flex: 1 1 16rem; min-width: 0; overflow-wrap: anywhere; color: #b8b0e8; }
.row > :deep(.tier-marks) { display: contents; }
</style>
