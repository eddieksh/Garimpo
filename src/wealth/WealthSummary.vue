<script setup lang="ts">
// The two numbers the page is for: what there is, and how fast it grows.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import DivineSign from "./DivineSign.vue";
import { amount, gained, lasting, moment } from "./format";
import type { Rate } from "./rate";
import type { Total } from "./worth";

const props = defineProps<{ total: Total; at: number; rate: Rate; /** The one the rate is of, where there are several. */ tab?: string }>();
const leftOut = computed(() => {
  const { unread, unpriced } = props.total;
  return [unread && t("{n} unreadable", { n: unread }), unpriced && t("{n} without a price", { n: unpriced })].filter(Boolean).join(", ");
});
const earned = computed(() => ("perHour" in props.rate ? props.rate : undefined));
const about = computed(() => ("reason" in props.rate ? t(props.rate.reason) : [t("over {time} played", { time: lasting(props.rate.seconds) }), props.tab].filter(Boolean).join(" · ")));
</script>

<template>
  <div class="summary">
    <div>
      <p class="total">
        <template v-if="total.divines !== undefined">{{ amount(total.divines) }} <DivineSign /></template>
        <template v-else>— <small>{{ t("no divine rate") }}</small></template>
      </p>
      <p class="dim">{{ moment(at) }}<template v-if="leftOut"> · {{ t("not counted: {list}", { list: leftOut }) }}</template></p>
    </div>
    <div class="rate">
      <p :title="earned && t('{gain} divine, {n} counters compared', { gain: gained(earned.gain), n: earned.compared })">
        <strong>{{ earned ? gained(earned.perHour) : "—" }}</strong> <DivineSign /> {{ t("per hour") }}
      </p>
      <p class="dim">{{ about }}</p>
    </div>
  </div>
</template>

<style scoped>
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, max-content)); gap: 0.6rem 2.5rem; margin-bottom: 0.7rem; padding: 0.7rem 0.9rem; border: 1px solid #2b3d42; border-radius: 4px; background: #17262a; }
p { margin: 0; }
.total { font-size: 1.7rem; line-height: 1.25; }
.total small { color: #9db0b0; font-size: 0.55em; }
.rate p:first-child { font-size: 1.15rem; line-height: 2.125rem; }
</style>
