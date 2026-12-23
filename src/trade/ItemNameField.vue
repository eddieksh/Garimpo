<script setup lang="ts">
// The item's name or base from the site's list, or any words for the site to look for.
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import { textIn } from "../ui/field";
import type { AdvancedSearch } from "./advanced-search";
import { findNames, type NameChoice } from "./site-lists";

/** Changed in place, as in every part of the form. */
const props = defineProps<{ search: AdvancedSearch }>();

const AT_FIRST = 12;
const MORE = 60;
const shown = ref(AT_FIRST);
const choosing = ref(false);
const names = computed(() => (choosing.value ? findNames(props.search.term, shown.value) : { found: [], total: 0 }));
const version = (disc: string) => (disc ? ` (${disc})` : "");

function type(event: Event) {
  props.search.term = textIn(event);
  shown.value = AT_FIRST;
  choosing.value = props.search.term.trim() !== "";
}
function take({ name, type, disc }: NameChoice) {
  Object.assign(props.search, { name, type, disc, term: "" });
  choosing.value = false;
}
const drop = () => Object.assign(props.search, { name: "", type: "", disc: "" });
</script>

<template>
  <div class="item-name">
    <label for="trade-name">{{ t("Name, base or text") }}</label>
    <p v-if="search.name || search.type">
      {{ [search.name, search.type].filter(Boolean).join(" · ") }}{{ version(search.disc) }}
      <button type="button" class="unname" :title="t('Search any item instead')" :aria-label="t('Search any item instead')" @click="drop">✕</button>
    </p>
    <input v-else id="trade-name" type="search" :value="search.term" :placeholder="t('Unique, base type, gem…')" @input="type" />
    <template v-if="names.total">
      <ul>
        <li v-for="choice in names.found" :key="choice.name + choice.type + choice.disc">
          <button type="button" class="name-choice" @click="take(choice)">
            <span><b v-if="choice.name">{{ choice.name }}</b> {{ choice.type }}{{ version(choice.disc) }}</span><span class="kind">{{ t(choice.group) }}</span>
          </button>
        </li>
        <li v-if="names.found.length < names.total"><button type="button" @click="shown += MORE">{{ t("Show more ({shown} of {total})", { shown: names.found.length, total: names.total }) }}</button></li>
      </ul>
      <p class="hint">{{ t("Pick one, or keep the text: the trade site then searches it in the listings.") }}</p>
    </template>
  </div>
</template>

<style scoped>
.item-name { display: grid; grid-column: 1 / -1; gap: 0.15rem; }
label { color: #9db0b0; font-size: 0.82em; }
p:not(.hint) { display: flex; align-items: center; justify-content: space-between; margin: 0; color: #ffcf70; font-size: 0.9em; }
ul { max-height: 15em; overflow-y: auto; border: 1px solid #2b3d42; border-radius: 3px; }
li button { display: flex; justify-content: space-between; gap: 0.5rem; width: 100%; border-color: transparent; background: none; text-align: left; }
b { color: #ffcf70; }
</style>
