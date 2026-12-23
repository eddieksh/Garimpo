<script setup lang="ts">
import { watch } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { CraftPrices } from "./craft-prices";
import { methodName, methodPicture, STATES } from "./craft-words";
import type { MethodSearch } from "./method-search";
import { CATALOGUE } from "./methods";
import { canUse } from "./simulator";

const props = defineProps<{ search: MethodSearch; prices: CraftPrices }>();
const emit = defineEmits<{ choose: [name: string]; layout: [] }>();
const { words, onlyUsable, isSearching, found, families, flip } = props.search;
watch(families, () => emit("layout"), { flush: "post" });
</script>

<template>
  <div>
    <div class="look">
      <input v-model="words" type="search" :placeholder="t('Search a method, an effect or a modifier…')" :aria-label="t('Search a method, an effect or a modifier…')" />
      <label><input v-model="onlyUsable" type="checkbox" /> {{ t("Only what works on this item") }}</label>
    </div>
    <p class="hint">{{ t("{n} methods and materials. ✓ works on the item as it is now, ? depends on something the copy doesn't say, ✗ doesn't work, i for information.", { n: found.length }) }}</p>
    <p v-if="!found.length" class="warn">{{ t("Nothing matches this search.") }}</p>
    <section v-for="{ id, name, members, usable, isOpen } in families" :key="id">
      <button type="button" class="family" :aria-expanded="isOpen" :disabled="isSearching" @click="flip(id)">
        <AppIcon :name="isOpen ? 'chevron-down' : 'chevron-right'" />
        <span class="title">{{ t(name) }}</span>
        <small v-if="usable" class="yes">{{ t("{n} usable", { n: usable }) }}</small>
        <small>{{ members.length }}</small>
      </button>
      <template v-if="isOpen">
        <button v-for="{ method, status } in members" :key="method.name" type="button" class="method" :class="{ off: !canUse(status) }" @click="emit('choose', method.name)">
          <span class="sign" :class="status.state" :title="t(STATES[status.state].words)">{{ STATES[status.state].sign }}</span>
          <img v-if="methodPicture(method)" :src="methodPicture(method)" alt="" loading="lazy" />
          <span class="text">{{ methodName(method.name) }}<span v-if="status.state === 'no' && status.reason" class="hint">{{ t(status.reason) }}</span></span>
          <span v-if="prices.shown" class="price">{{ prices.of(method.name) }}</span>
        </button>
      </template>
    </section>
    <p class="hint">{{ t("Names from the public economy lists of {date} and the game data {version}. A missing price doesn't mean a method was removed.", { date: CATALOGUE.snapshot, version: CATALOGUE.version }) }}</p>
  </div>
</template>

<style scoped>
.look { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.8rem; }
.look [type="search"] { flex: 1 1 14em; min-width: 0; font-size: 0.9em; }
.family { display: flex; align-items: center; gap: 0.6em; width: 100%; margin-top: 0.25rem; color: #eaf0ea; font-size: 0.9em; text-align: left; }
.title { flex: 1; }
small { color: #9db0b0; white-space: nowrap; }
small.yes { color: #6fd08c; }
.method { display: flex; align-items: center; gap: 0.45em; width: 100%; margin-top: 0.15rem; padding: 0.15rem 0.4rem; font-size: 0.88em; text-align: left; }
.text { flex: 1; min-width: 0; color: #eaf0ea; }
.text .hint { display: block; }
.off .text { color: #9db0b0; }
</style>
