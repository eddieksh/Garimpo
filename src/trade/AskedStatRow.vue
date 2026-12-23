<script setup lang="ts">
import { computed } from "vue";
import { t } from "../i18n/i18n";
import type { AskedStat } from "./asked-stats";

const props = defineProps<{ stat: AskedStat }>();
const emit = defineEmits<{ tick: []; bound: [end: "min" | "max", value: number | undefined] }>();

function write(end: "min" | "max", event: Event) {
  const text = (event.target as HTMLInputElement).value.trim().replace(",", ".");
  const value = Number(text);
  emit("bound", end, text && Number.isFinite(value) ? value : undefined);
}
/** How far along its roll the least asked for is. */
const from = computed(() => {
  const { roll, pick } = props.stat;
  if (!roll) return "0%";
  const share = ((pick.min ?? roll.high) - roll.low) / (roll.high - roll.low);
  return `${Math.min(1, Math.max(0, share)) * 100}%`;
});
</script>

<template>
  <div class="stat" :class="{ on: stat.pick.checked, nested: stat.nested }">
    <label :title="stat.hint">
      <input type="checkbox" :checked="stat.pick.checked" @change="emit('tick')" />
      <span class="text">{{ stat.label }}<template v-if="stat.value !== undefined">: <b>{{ stat.value }}</b></template></span>
    </label>
    <span v-if="!stat.flag" class="bounds">
      <input type="number" :step="stat.step" :value="stat.pick.min" :placeholder="t('min')" :title="t('Lowest value searched')" @change="write('min', $event)" />
      <input type="number" :step="stat.step" :value="stat.pick.max" :placeholder="t('max')" :title="t('Highest value searched')" @change="write('max', $event)" />
    </span>
    <p v-if="stat.tag || stat.tiers.length || stat.why || stat.roll || stat.now !== undefined" class="about">
      <span v-if="stat.tag" :class="stat.group">{{ t(stat.tag) }}</span>
      <b v-for="tier in stat.tiers" :key="tier" :class="`t${tier}`">T{{ tier }}</b>
      <span v-if="stat.now !== undefined" class="quality" :title="t('Searched at 20% quality, as the trade site counts it. The item has less quality: {now} now.', { now: stat.now })">Q 20%</span>
      <i v-if="stat.why">{{ t(stat.why) }}</i>
      <input
        v-if="stat.roll" type="range" :min="stat.roll.low" :max="stat.roll.high" :step="stat.step" :value="stat.pick.min" :style="{ '--from': from }"
        :title="`${stat.roll.low} – ${stat.roll.high}`" :aria-label="t('Lowest value searched')" @input="write('min', $event)"
      />
    </p>
  </div>
</template>

<style scoped>
.stat { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0 0.5rem; padding: 0.3rem 0.15rem; border-bottom: 1px solid #22353a; color: #9db0b0; }
.on { color: #eaf0ea; }
.nested { margin-left: 1.3rem; }
label { display: flex; gap: 0.45rem; cursor: pointer; }
input[type="checkbox"] { flex: none; margin: 0.15em 0 0; accent-color: #6fd08c; }
.text { font-size: 0.92em; line-height: 1.3; }
.text::first-letter { text-transform: uppercase; }

.bounds { display: flex; overflow: hidden; border-radius: 4px; }
.bounds input { width: 3.1rem; padding: 0.15rem; border: 0; border-left: 1px solid #142124; background: #0f1b1e; color: inherit; font: inherit; font-size: 0.88em; text-align: center; appearance: textfield; }
.bounds input::-webkit-inner-spin-button { display: none; }
.bounds input::placeholder { color: #4c6269; }
.bounds input:focus { outline: 1px solid #6fd08c; outline-offset: -1px; }

.about { display: flex; flex-wrap: wrap; grid-column: 1 / -1; align-items: center; gap: 0.15rem 0.35rem; margin: 0 0 0 1.45rem; color: #84989a; font-size: 0.72em; }
.about b, .total, .rune, .quality { padding: 0 0.3rem; border: 1px solid #2b3d42; border-radius: 3px; }
.about b { font-weight: normal; }
.about .t1 { border-color: #f2b84b; background: #f2b84b; color: #14201f; font-weight: 700; }
.about .t2 { border-color: #8a6a2a; color: #f2b84b; }
.total { background: #2b3d42; color: #c0cdca; }
.rune { border-color: #2a5f8a; background: #2a5f8a; color: #dcecff; }
.quality { cursor: help; }

/* From the least asked for to the best roll. The colour is the user's (Options, "Overlay"). */
input[type="range"] { --bar: var(--price-bars, #4f8f7b); width: 11rem; height: 0.8rem; margin: 0 0 0 auto; appearance: none; background: none; cursor: pointer; }
input[type="range"]::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(90deg, #2b3d42 var(--from), var(--bar) var(--from)); }
input[type="range"]::-webkit-slider-thumb { width: 10px; height: 10px; margin-top: -3px; appearance: none; border: 1px solid #142124; border-radius: 50%; background: var(--bar); }
</style>
