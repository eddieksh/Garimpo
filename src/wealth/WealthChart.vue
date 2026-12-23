<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from "vue";
import { t } from "../i18n/i18n";
import { textIn } from "../ui/field";
import { CHART_HEIGHT, chartOf } from "./chart";
import DivineSign from "./DivineSign.vue";
import { amount, moment } from "./format";

const props = defineProps<{ points: { id: string; at: number; divines: number }[]; /** The user's, or none. */ color?: string; /** The one it has then. */ usual: string }>();
const emit = defineEmits<{ color: [color: string | undefined] }>();

// It is drawn as wide as it is shown, or its letters would shrink with the window.
const NARROWEST = 220, MANY = 60;
const box = ref<HTMLElement>();
const width = ref(600);
const watcher = new ResizeObserver(([seen]) => { width.value = Math.max(NARROWEST, Math.floor(seen!.contentRect.width)); });
onMounted(() => watcher.observe(box.value!));
onUnmounted(() => watcher.disconnect());

const chart = computed(() => chartOf(props.points, width.value));
const line = computed(() => chart.value?.dots.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
</script>

<template>
  <div ref="box" class="chart">
    <template v-if="chart">
      <header>
        <h2>{{ t("History") }} <DivineSign /></h2>
        <label class="dim">{{ t("Line") }} <input type="color" :value="color ?? usual" @change="emit('color', textIn($event))" /></label>
        <button v-if="color" type="button" class="small" @click="emit('color', undefined)">{{ t("Default color") }}</button>
      </header>
      <svg :width="width" :height="CHART_HEIGHT" :viewBox="`0 0 ${width} ${CHART_HEIGHT}`" role="img" :aria-label="t('Wealth in divines over time')">
        <template v-for="({ y, text }, place) in chart.levels" :key="place">
          <line :x1="chart.left" :x2="chart.right" :y1="y" :y2="y" />
          <text :x="chart.left - 6" :y="y + 4" text-anchor="end">{{ text }}</text>
        </template>
        <g :style="{ color: color ?? 'var(--price-bars, #4f8f7b)' }">
          <polyline :points="line" />
          <circle v-for="{ id, at, divines, x, y } in chart.dots" :key="id" :cx="x" :cy="y" :r="chart.dots.length > MANY ? 2 : 3.5"><title>{{ moment(at) }} · {{ amount(divines) }} div</title></circle>
        </g>
        <text v-for="{ x, text, anchor } in chart.dates" :key="x" :x="x" :y="CHART_HEIGHT - 12" :text-anchor="anchor">{{ text }}</text>
      </svg>
    </template>
  </div>
</template>

<style scoped>
.chart { min-width: 0; overflow: hidden; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.8rem; margin: 0.4rem 0; }
label { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; }
[type="color"] { width: 2rem; height: 1.4rem; padding: 0; border: 1px solid #46626a; border-radius: 3px; background: none; cursor: pointer; }
svg { display: block; border-radius: 4px; background: #17262a; }
line { stroke: #2b3d42; }
text { fill: #9db0b0; font-size: 11px; }
polyline { fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
circle { fill: currentColor; }
</style>
