<script setup lang="ts">
// What came out of the method: only the user knows, so they are asked, and the step is added with their answer.
import { computed, ref, watch } from "vue";
import { t } from "../i18n/i18n";
import type { CraftPrices } from "./craft-prices";
import { logWords, sideWords } from "./craft-words";
import InstilPicker from "./InstilPicker.vue";
import { INSTIL_REPLACES } from "./simulate";
import type { Simulator } from "./simulator";
import TierChoice from "./TierChoice.vue";

const props = defineProps<{ craft: Simulator; prices: CraftPrices; showChances?: boolean }>();
const emit = defineEmits<{ layout: [] }>();
const { stage, item, context, state, marks, answered, restart, answer } = props.craft;

const amount = ref<number | "">("");
const isCorrupted = ref(false);
watch(stage, (now) => {
  amount.value = now?.type === "number" ? now.min : "";
  isCorrupted.value = false;
}, { immediate: true });
const isAllowed = computed(() => stage.value?.type === "number" && Number.isInteger(amount.value) && +amount.value >= stage.value.min && +amount.value <= stage.value.max);

// Where the window is narrow this is under the item, and a click there can change what is out of sight.
const EDGE = 120;
const box = ref<HTMLElement>();
watch(marks, (now) => {
  const top = now.length ? box.value?.getBoundingClientRect?.().top : undefined;
  if (top !== undefined && top > window.innerHeight - EDGE) box.value!.scrollIntoView({ block: "nearest" });
}, { flush: "post" });
</script>

<template>
  <div v-if="stage && stage.type !== 'done'" ref="box" class="stage">
    <p v-if="stage.type === 'blocked'" class="warn">{{ t(stage.reason) }}</p>
    <template v-else-if="stage.type === 'mods'">
      <h4>{{ t(stage.title) }}</h4>
      <p class="warn">{{ t("Mark it on the item itself: the result comes next.") }}</p>
    </template>
    <template v-else-if="stage.type === 'confirm'">
      <p v-for="(entry, place) in stage.log" :key="place">{{ logWords(entry) }} <span v-if="entry.side" class="kind">{{ sideWords(entry.side) }}</span></p>
      <button type="button" class="apply" @click="answer(stage.next())">{{ t("Add this step") }}</button>
    </template>
    <template v-else-if="stage.type === 'text'">
      <h4>{{ t(stage.title) }}</h4>
      <button v-for="({ text, mod, side }, place) in stage.options" :key="place" type="button" class="choice" @click="answer(stage.next(place))">
        {{ mod ? text : t(text) }} <span v-if="side" class="kind">{{ sideWords(side, state.stopped ? undefined : context) }}</span>
      </button>
    </template>
    <template v-else-if="stage.type === 'number'">
      <h4>{{ t(stage.title) }}</h4>
      <p class="buttons">
        <input v-model.number="amount" type="number" step="1" :min="stage.min" :max="stage.max" :aria-label="t(stage.title)" />
        <span class="hint">{{ t("from {min} to {max}", { min: stage.min, max: stage.max }) }}</span>
        <label v-if="stage.mayCorrupt"><input v-model="isCorrupted" type="checkbox" /> {{ t("The item became Corrupted") }}</label>
        <button type="button" class="apply" :disabled="!isAllowed" @click="answer(stage.next(+amount, isCorrupted))">{{ t("Add this step") }}</button>
      </p>
    </template>
    <InstilPicker
      v-else-if="stage.type === 'instil'" :item="item" :told="state.notes.includes(INSTIL_REPLACES)" :priced="prices.shown" :price-of="prices.of" :cost-of="prices.together"
      @pick="(passive) => stage?.type === 'instil' && answer(stage.next(passive))" @layout="emit('layout')"
    />
    <TierChoice v-else :stage="stage" :show-chances="showChances" @choose="(family, tier) => stage?.type === 'family' && answer(stage.next(family, tier))" />
    <button v-if="answered || marks.length" type="button" class="again" @click="restart">{{ t("Start this step again") }}</button>
  </div>
</template>

<style scoped>
.stage { margin-top: 0.5rem; border-top: 1px solid #2b3d42; }
.again { margin-top: 0.4rem; font-size: 0.85em; }
.apply + .again { margin-left: 0.4rem; }
</style>
