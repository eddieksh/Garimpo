<script setup lang="ts">
import { iconShapes, type IconName } from "./icons";
defineProps<{ name: IconName }>();
</script>

<template>
  <svg class="icon-shape" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" v-html="iconShapes[name]" />
</template>

<style scoped>
.icon-shape { flex: none; width: 1em; height: 1em; vertical-align: -0.125em; }
</style>
