<script setup lang="ts">
// All the filters of the site's form, by section, and a field to find one, or a modifier, by its words.
import { computed, ref, watch } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import { textIn } from "../ui/field";
import { setFilter, sortChoices, type AdvancedSearch, type ItemHints } from "./advanced-search";
import ItemNameField from "./ItemNameField.vue";
import SiteFilter from "./SiteFilter.vue";
import { filterMatches, findStats, SECTIONS, STATUSES } from "./site-lists";

const props = defineProps<{ search: AdvancedSearch; hints: ItemHints; open: string[] }>();
const emit = defineEmits<{ addStat: [id: string]; layout: [] }>();

const words = ref("");
const finding = computed(() => words.value.trim() !== "");
const stats = computed(() => findStats(words.value, "", 8));
const sections = computed(() => SECTIONS.map((section) => ({
  section,
  filters: finding.value ? section.filters.filter((filter) => filterMatches(section, filter, words.value, t)) : section.filters,
  asked: Object.keys(props.search.filters[section.id] ?? {}).length,
  isOpen: finding.value || props.open.includes(section.id),
  isOff: props.search.off.includes(section.id),
})).filter(({ filters }) => filters.length));

function flip(list: string[], id: string) {
  const at = list.indexOf(id);
  if (at < 0) list.push(id);
  else list.splice(at, 1);
}

const orders = computed(() => sortChoices(props.search).map(({ key, name, stat, group }) => ({ key, name: t(name, { ...(stat && { stat }), ...(group && { n: group }) }) })));
/** The cheapest first. Of anything else, the most. */
function orderBy(event: Event) {
  const key = textIn(event);
  props.search.sort = { key, dir: key === "price" ? "asc" : "desc" };
}
const turned = computed(() => (props.search.sort.dir === "asc" ? t("Lowest first: click for the highest first") : t("Highest first: click for the lowest first")));
const turn = () => { props.search.sort.dir = props.search.sort.dir === "asc" ? "desc" : "asc"; };

watch(() => [sections.value.length, stats.value.found.length, props.open.length].join(), () => emit("layout"), { flush: "post" });
</script>

<template>
  <div class="item-filters">
    <div class="first">
      <ItemNameField :search="search" />
      <label>
        {{ t("Listing type") }}
        <select class="status" :value="search.status" @change="search.status = textIn($event)"><option v-for="{ id, text } in STATUSES" :key="id" :value="id">{{ t(text) }}</option></select>
      </label>
      <div>
        <label for="trade-order">{{ t("Sort by") }}</label>
        <span class="order">
          <select id="trade-order" :value="search.sort.key" @change="orderBy"><option v-for="{ key, name } in orders" :key="key" :value="key">{{ name }}</option></select>
          <button type="button" class="turn" :title="turned" :aria-label="turned" @click="turn"><AppIcon :name="search.sort.dir === 'asc' ? 'chevron-up' : 'chevron-down'" /></button>
        </span>
      </div>
    </div>

    <input class="finder" type="search" :value="words" :placeholder="t('Find a filter or a modifier')" :aria-label="t('Find a filter or a modifier')" @input="words = textIn($event)" />
    <ul v-if="stats.total" class="stats">
      <li v-for="{ id, text, group } in stats.found" :key="id + text"><button type="button" class="found-stat" :title="t('Add this modifier')" @click="emit('addStat', id)">+ <span class="kind">{{ t(group) }}</span> {{ text }}</button></li>
      <li v-if="stats.found.length < stats.total" class="hint">{{ t("{n} modifiers in all: type more words, or add one from a group, under Modifiers.", { n: stats.total }) }}</li>
    </ul>
    <p v-if="finding && !sections.length && !stats.total" class="hint">{{ t("No filter or modifier has these words.") }}</p>

    <section v-for="{ section, filters, asked, isOpen, isOff } in sections" :key="section.id" :class="{ off: isOff }">
      <header>
        <button type="button" class="fold" :aria-expanded="isOpen" @click="flip(open, section.id)">
          <AppIcon :name="isOpen ? 'chevron-down' : 'chevron-right'" /> {{ t(section.title ?? section.id) }} <b v-if="asked">{{ asked }}</b>
        </button>
        <label v-if="asked" class="applied check" :title="t('Untick to keep these filters without applying them')"><input type="checkbox" :checked="!isOff" @change="flip(search.off, section.id)" />{{ t("Applied") }}</label>
      </header>
      <div v-if="isOpen" class="fields">
        <SiteFilter
          v-for="filter in filters" :key="filter.id" :filter="filter" :asked="search.filters[section.id]?.[filter.id]" :own="hints[`${section.id}.${filter.id}`]" :data-filter="`${section.id}.${filter.id}`"
          @change="(value) => setFilter(search, section.id, filter.id, value)"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.item-filters { display: grid; align-content: start; gap: 0.35rem; }
.first { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.35rem 0.5rem; }
.first label { color: #9db0b0; font-size: 0.82em; }
.status { width: 100%; }
.order { display: flex; gap: 0.2rem; }
.order select { flex: 1; }

.stats { max-height: 15em; overflow-y: auto; border: 1px solid #2b3d42; border-radius: 3px; }
.stats .hint { padding: 0 0.45rem; }
.found-stat { width: 100%; border-color: transparent; background: none; text-align: left; white-space: pre-line; }

section { border: 1px solid #2b3d42; border-radius: 4px; }
header { display: flex; align-items: center; padding-right: 0.5rem; }
.fold { flex: 1; padding: 0.3rem 0.5rem; border-color: transparent; background: none; color: #eaf0ea; font-size: 0.9em; text-align: left; }
.fold b { margin-left: 0.3rem; padding: 0 0.4em; border: 1px solid #6fd08c; border-radius: 1em; color: #6fd08c; font-size: 0.85em; }
.fields { padding: 0.1rem 0.5rem 0.45rem; }
.off .fields { opacity: 0.5; }
</style>
