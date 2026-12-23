<script setup lang="ts">
// What a unique goes for on poe.ninja, and how it moved in a week.
import { t } from "../i18n/i18n";
import { priceText } from "../market/price-text";
import { percent, sparkline, tone } from "../market/rows";
import { FEW_LISTINGS, type Unique } from "../market/unique-prices";

defineProps<{ unique: Unique }>();
</script>

<template>
  <p class="market">
    {{ t("Market price") }} <b>≈ {{ priceText(unique.exalted) }}</b>
    <span class="week" :class="tone(unique.change)" :title="t('Last 7 days')">
      <svg v-if="sparkline(unique.days)" viewBox="0 0 60 20" width="60" height="20" aria-hidden="true"><path :d="sparkline(unique.days)" /></svg>
      {{ percent(unique.change) }}
    </span>
    <span :class="{ warn: unique.listings < FEW_LISTINGS }">{{ t("{n} on sale", { n: unique.listings }) }}</span>
  </p>
</template>

<style scoped>
p { display: flex; flex-wrap: wrap; align-items: center; gap: 0.15rem 0.6rem; margin: 0.15rem 0 0; color: #9db0b0; font-size: 0.9em; }
b { color: #eaf0ea; }
.week { display: inline-flex; align-items: center; gap: 0.4rem; }
path { fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linejoin: round; }
.good { color: #6fd08c; }
.bad { color: #ff8a7a; }
.warn { color: #f2b84b; }
</style>
