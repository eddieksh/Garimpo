<script setup lang="ts">
// What the user thinks of a modifier: which of its tiers are too low, fair or wanted, and what each is worth.
import { computed, reactive, ref, watch } from "vue";
import { t } from "../i18n/i18n";
import { autoScore, DEFAULT_T1_POINTS } from "./gear-score";
import type { Grade, RuleRanges, TierRange } from "./tier-rules";

const props = defineProps<{ ranges?: RuleRanges; /** How many it has. */ tiers: number }>();
const emit = defineEmits<{ change: [ranges: RuleRanges] }>();

const say = (text: string) => text;
const MARKS: { grade: Grade; sign: string; about: string }[] = [
  { grade: "low", sign: "⛔", about: say("Red: tiers too low for this build") },
  { grade: "fair", sign: "⚠", about: say("Orange: fair tiers") },
  { grade: "good", sign: "★", about: say("Green: the tiers you want") },
];

// The rule is saved with each key and comes back later: what is typed meanwhile must not be lost.
const root = ref<HTMLElement>();
const rule = ref<RuleRanges>({});
/** By box: what is in it, until the user leaves them all. */
const typed = reactive(new Map<string, string>());
const each = ref(false);
watch(
  () => props.ranges,
  (saved) => {
    if (root.value?.contains(document.activeElement)) return;
    typed.clear();
    rule.value = { ...saved };
    each.value ||= !!saved?.scores?.some((points) => points !== null);
  },
  { immediate: true },
);
function change(part: RuleRanges) {
  rule.value = { ...rule.value, ...part };
  emit("change", rule.value);
}

/** One tier alone is in the first box only. */
function limits(grade: Grade): [string, string] {
  const [from, to] = rule.value[grade] ?? [];
  const saved = [from, from === to ? undefined : to];
  return [0, 1].map((side) => typed.get(`${grade}${side}`) ?? String(saved[side] ?? "")) as [string, string];
}
function setLimit(grade: Grade, side: number, text: string) {
  typed.set(`${grade}${side}`, text);
  const given = limits(grade).map((box) => Number(box.trim()) || 0).filter(Boolean);
  const range: TierRange = given.length ? [given[0]!, given[given.length - 1]!] : [];
  change({ [grade]: range });
}
function flip(grade: Grade) {
  typed.delete(`${grade}0`);
  typed.delete(`${grade}1`);
  change({ [grade]: rule.value[grade] ? null : [] });
}

const number = (text: string) => {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) ? value : null;
};
const best = computed(() => typed.get("best") ?? String(rule.value.score ?? ""));
function setBest(text: string) {
  typed.set("best", text);
  change({ score: number(text) });
}
const points = computed(() => Array.from({ length: props.tiers }, (_, place) => typed.get(`tier${place}`) ?? String(rule.value.scores?.[place] ?? "")));
function setPoints(place: number, text: string) {
  typed.set(`tier${place}`, text);
  change({ scores: points.value.map(number) });
}
const written = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <span ref="root" class="tier-marks">
    <span class="line">
      <span v-for="{ grade, sign, about } in MARKS" :key="grade" :class="['mark', grade, { on: rule[grade] }]">
        <button type="button" :title="t(about)" :aria-pressed="!!rule[grade]" @click="flip(grade)">{{ sign }}</button>
        <input
          v-for="(text, side) in limits(grade)" :key="side" :value="text" type="text" inputmode="numeric"
          :placeholder="rule[grade] ? t('all') : 'T'" :title="side ? t('To tier') : t('From tier')" @input="setLimit(grade, side, written($event))"
        />
      </span>
      <span class="points">
        <input
          :value="best" :class="{ on: rule.score != null }" type="text" inputmode="decimal" :placeholder="`${DEFAULT_T1_POINTS} pts`"
          :title="t('Gear score: points of the best tier (T1), 100 when empty. Each lower tier gets 10% of them less.')" @input="setBest(written($event))"
        />
        <button type="button" :aria-expanded="each" :title="t('Points of each tier, typed by hand')" @click="each = !each">{{ t("per tier") }}</button>
      </span>
    </span>
    <span v-if="each" class="each">
      <label v-for="(text, place) in points" :key="place">
        T{{ place + 1 }}
        <input :value="text" type="text" inputmode="decimal" :placeholder="String(autoScore(rule.score ?? DEFAULT_T1_POINTS, place + 1))" @input="setPoints(place, written($event))" />
      </label>
    </span>
  </span>
</template>

<style scoped>
.tier-marks, .line { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.6rem; }
.tier-marks { --edge: #2b3d42; }
.mark, .points, label { display: inline-flex; align-items: center; gap: 0.15rem; }
/* Under the marks, on lines of its own. */
.each { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: 0.35rem 0.8rem; color: #9db0b0; font-size: 0.85em; }

input, button { font: inherit; border: 1px solid var(--edge); border-radius: 3px; }
input { width: 2.6em; padding: 0 0.1rem; color: #eaf0ea; background: #101c1f; text-align: center; font-size: 0.9em; }
input::placeholder { color: #84989a; }
.points input { width: 3.8em; }
.each input { width: 3em; }
.points input.on { --edge: #2f6a8a; color: #8fc8e8; }
button { padding: 0 0.3rem; color: #84989a; background: #17262a; line-height: 1.3; cursor: pointer; }
.points button { font-size: 0.8em; }
.points button[aria-expanded="true"] { --edge: #2f6a8a; color: #8fc8e8; }

.mark:not(.on) { opacity: 0.55; }
.mark:not(.on) button { filter: grayscale(1); }
.mark:not(.on):hover { opacity: 0.85; }
.mark.on button { color: var(--mark); }
.mark.low.on { --mark: #ff7a6b; --edge: #8f353a; }
.mark.fair.on { --mark: #f0a65a; --edge: #855a2e; }
.mark.good.on { --mark: #8fd6a8; --edge: #387250; }
</style>
