<script setup lang="ts">
// A modifier's text, its known terms underlined and explained on hover or focus.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import { gameTermParts } from "./game-terms";

const props = defineProps<{ text: string }>();
const parts = computed(() => gameTermParts(props.text));
</script>

<template>
  <template v-for="({ text: words, definition }, i) in parts" :key="i"><dfn v-if="definition" tabindex="0" :title="t(definition)" :aria-label="`${words}: ${t(definition)}`">{{ words }}</dfn><template v-else>{{ words }}</template></template>
</template>

<style scoped>
dfn { font-style: inherit; cursor: help; text-decoration: underline dotted; text-underline-offset: 0.2em; }
dfn:focus-visible { outline: 1px solid #f2b84b; outline-offset: 2px; }
</style>
