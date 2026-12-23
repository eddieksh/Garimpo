<script setup lang="ts">
// A value in one currency or two: each amount after its currency's icon.
import { ref } from "vue";

defineProps<{ prices: { amount: string; unit: string; icon?: string | null }[] }>();
/** Icons that couldn't be loaded: the currency's short name instead. */
const broken = ref(new Set<string>());
</script>

<template>
  <span v-for="p in prices" :key="p.unit" class="amount">
    <template v-if="p.icon && !broken.has(p.icon)"><img :src="p.icon" :alt="p.unit" @error="broken.add(p.icon!)" />{{ p.amount }}</template>
    <template v-else>{{ p.amount }} {{ p.unit }}</template>
  </span>
</template>

<style scoped>
.amount { display: inline-flex; align-items: center; gap: 0.25rem; }
.amount + .amount { margin-left: 0.35rem; }
img { width: 1.6rem; height: 1.6rem; object-fit: contain; }
</style>
