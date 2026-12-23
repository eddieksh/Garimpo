<script setup lang="ts">
// The modifiers asked for, in the site's groups: all of them, none, so many, or by weight.
import { computed, watch } from "vue";
import { t } from "../i18n/i18n";
import StatPicker from "../item/StatPicker.vue";
import { numberIn, textIn } from "../ui/field";
import { checkSort, GROUP_TYPES, isWeighted, newGroup, type AdvancedSearch, type StatGroup, type StatGroupType } from "./advanced-search";
import RangeFields from "./RangeFields.vue";
import { statGroupName, statText } from "./site-lists";

const props = defineProps<{ search: AdvancedSearch }>();
const emit = defineEmits<{ layout: [] }>();
const say = (text: string) => text;

/** Room to craft is asked for as if it were a modifier. */
const ROOM = [
  { label: say("Open prefix"), id: "pseudo.pseudo_number_of_empty_prefix_mods" },
  { label: say("Open suffix"), id: "pseudo.pseudo_number_of_empty_suffix_mods" },
  { label: say("Open modifier"), id: "pseudo.pseudo_number_of_empty_affix_mods" },
];
const helpOf = (type: StatGroupType) => GROUP_TYPES.find(({ id }) => id === type)?.help ?? "";
const hasRange = ({ type }: StatGroup) => type === "count" || isWeighted(type);

function add({ type, rows }: StatGroup, id: string, min?: number) {
  if (isWeighted(type)) rows.push({ id, weight: 1 });
  else rows.push({ id, ...(min !== undefined && { min }) });
}
/** To those all of which it must have. */
function mustHave(id: string, min?: number) {
  const { stats } = props.search;
  let group = stats.find(({ type, disabled }) => type === "and" && !disabled);
  if (!group) group = stats[stats.push(newGroup()) - 1]!;
  add(group, id, min);
}
defineExpose({ mustHave });

function turnInto(group: StatGroup, type: StatGroupType) {
  group.type = type;
  if (type === "count") group.min ??= 1;
  if (isWeighted(type)) for (const row of group.rows) row.weight ??= 1;
  checkSort(props.search);
}
function removeGroup(place: number) {
  const { stats, sort } = props.search;
  stats.splice(place, 1);
  // An order by "group 3" would be by another one from here on.
  if (sort.key.startsWith("statgroup.")) sort.key = "";
  checkSort(props.search);
}
function removeRow({ rows }: StatGroup, place: number) {
  rows.splice(place, 1);
  checkSort(props.search);
}

const shape = computed(() => props.search.stats.map(({ type, rows }) => `${type} ${rows.length}`).join());
watch(shape, () => emit("layout"), { flush: "post" });
</script>

<template>
  <div class="modifier-groups">
    <h3>{{ t("Modifiers") }}</h3>
    <p class="buttons"><button v-for="{ id, label } in ROOM" :key="id" type="button" class="affix" :title="t('Adds it to the first And group, at least 1')" @click="mustHave(id, 1)">+ {{ t(label) }}</button></p>

    <section v-for="(group, place) in search.stats" :key="place" class="group" :class="{ off: group.disabled }">
      <header>
        <input type="checkbox" :checked="!group.disabled" :title="t('Untick to keep the group without applying it')" :aria-label="t('Untick to keep the group without applying it')" @change="group.disabled = !group.disabled" />
        <select :value="group.type" :aria-label="t('Kind of group')" @change="turnInto(group, textIn($event) as StatGroupType)"><option v-for="{ id, name } in GROUP_TYPES" :key="id" :value="id">{{ t(name) }}</option></select>
        <RangeFields v-if="hasRange(group)" :min="group.min" :max="group.max" @change="(range) => Object.assign(group, range)" />
        <button type="button" class="remove" :title="t('Remove this group')" :aria-label="t('Remove this group')" @click="removeGroup(place)">✕</button>
      </header>
      <p class="hint">{{ t(helpOf(group.type)) }} <template v-if="isWeighted(group.type)">{{ t("The trade site only answers weighted sums when you are logged in: set it here, then press Trade site.") }}</template></p>

      <div v-for="(row, at) in group.rows" :key="at" class="modifier" :class="{ on: !row.disabled }">
        <label>
          <input type="checkbox" :checked="!row.disabled" @change="row.disabled = !row.disabled" />
          <span><span class="kind">{{ t(statGroupName(row.id)) }}</span> <span class="words">{{ statText(row.id) }}</span></span>
        </label>
        <input v-if="isWeighted(group.type)" type="number" step="any" class="weight" :value="row.weight ?? 1" :title="t('Weight')" :aria-label="t('Weight')" @change="row.weight = numberIn($event) ?? 1" />
        <RangeFields v-else :min="row.min" :max="row.max" @change="(range) => Object.assign(row, range)" />
        <button type="button" class="remove" :title="t('Remove this modifier')" :aria-label="t('Remove this modifier')" @click="removeRow(group, at)">✕</button>
      </div>
      <StatPicker @add="(id) => add(group, id)" @layout="emit('layout')" />
    </section>

    <p class="buttons">
      {{ t("Add a group:") }}
      <button v-for="{ id, name, help } in GROUP_TYPES" :key="id" type="button" class="new-group" :title="t(help)" @click="search.stats.push(newGroup(id))">+ {{ t(name) }}</button>
    </p>
    <p class="hint">{{ t("Only on the trade site, with your login: live search and weighted sums. Press Trade site to open this search there.") }}</p>
  </div>
</template>

<style scoped>
.buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem; margin: 0.3rem 0; font-size: 0.85em; }
.buttons button { font-size: 1em; }
.group { margin-top: 0.35rem; padding: 0.35rem 0.45rem; border: 1px solid #2b3d42; border-radius: 4px; }
header { display: flex; align-items: center; gap: 0.35rem; }
header .remove { margin-left: auto; }
.modifier { display: flex; align-items: center; gap: 0.35rem; margin: 0 -0.2rem; padding: 0.12rem 0.2rem; border-radius: 3px; }
.modifier.on { background: #1f2a24; }
.modifier label { display: flex; flex: 1; gap: 0.35rem; min-width: 0; font-size: 0.85em; cursor: pointer; }
.modifier label input { flex: none; }
.words { white-space: pre-line; overflow-wrap: anywhere; }
.on .words { color: var(--current-mods, #8888ff); }
.off .modifier { opacity: 0.5; }
.weight { width: 4.5em; text-align: right; }
.remove { color: #9db0b0; }
</style>
