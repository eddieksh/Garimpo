<script setup lang="ts">
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { TradeRequest } from "./trade-request";

const props = defineProps<{ request: TradeRequest; back: string }>();
const emit = defineEmits<{ search: []; site: []; clear: []; back: [] }>();
const { loading, error } = props.request;
</script>

<template>
  <div class="actions">
    <button type="button" class="primary" :disabled="loading" @click="emit('search')">{{ loading ? t("Searching…") : t("Search") }}</button>
    <button type="button" class="site" :title="t('Opens the same search on the official trade site, in your browser')" @click="emit('site')">{{ t("Trade site") }} <AppIcon name="external-link" /></button>
    <slot />
    <button type="button" class="clear" :title="t('Remove every filter')" @click="emit('clear')">{{ t("Clear all") }}</button>
    <button type="button" class="back" @click="emit('back')">{{ back }}</button>
  </div>
  <p v-if="error" class="error" role="alert">{{ error }}</p>
</template>

<style scoped>
.actions { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.primary { flex: 1 1 8em; border-color: #6fd08c; background: #1d4034; color: #6fd08c; font-weight: 700; }
.error { margin: 0.35rem 0 0; color: #ff8a7a; font-size: 0.85em; line-height: 1.35; }
</style>
