<script setup lang="ts">
// The three places of the Withered Willow, filled in order from the emotions there are.
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { iconByName } from "./currencies";
import { INSTILLING_EMOTIONS } from "./instilling";

defineProps<{ priceOf: (name: string) => string }>();
const placed = defineModel<string[]>({ required: true });
const PLACES = 3;
const picture = (name: string) => (modData.icons[name] ? iconByName(name) : undefined);
</script>

<template>
  <div>
    <ol>
      <li v-for="place in PLACES" :key="place">
        <button v-if="placed[place - 1]" type="button" class="placed" :title="t('Click to take it out')" @click="placed = placed.filter((_, at) => at !== place - 1)">
          <img v-if="picture(placed[place - 1]!)" :src="picture(placed[place - 1]!)" alt="" />{{ placed[place - 1] }}<span aria-hidden="true">✕</span>
        </button>
        <span v-else class="free">{{ place }}. {{ t("empty") }}</span>
      </li>
    </ol>
    <div v-if="placed.length < PLACES" class="there-are">
      <button v-for="name in INSTILLING_EMOTIONS" :key="name" type="button" class="emotion" @click="placed = [...placed, name]">
        <img v-if="picture(name)" :src="picture(name)" alt="" loading="lazy" />{{ name }}<span v-if="priceOf(name)" class="price">{{ priceOf(name) }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
ol { display: grid; grid-template-columns: repeat(auto-fit, minmax(10.5em, 1fr)); gap: 0.3rem; margin: 0; padding: 0; list-style: none; }
.placed, .free { display: flex; align-items: center; gap: 0.4em; box-sizing: border-box; width: 100%; min-height: 2.1em; padding: 0.15rem 0.5rem; font-size: 0.85em; text-align: left; }
.placed { color: #eaf0ea; border-color: #6fd08c; }
.placed span { margin-left: auto; }
.free { color: #9db0b0; border: 1px dashed #46626a; border-radius: 4px; }
.there-are { display: flex; flex-wrap: wrap; gap: 0.25rem; margin-top: 0.35rem; }
.emotion { display: inline-flex; align-items: center; gap: 0.3em; padding: 0.1rem 0.4rem; font-size: 0.8em; }
img { flex: none; width: 1.4em; height: 1.4em; object-fit: contain; }
</style>
