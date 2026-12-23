<script setup lang="ts">
// One method: what it does, whether it works on the item, and what is asked to add it as a step.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { CraftPrices } from "./craft-prices";
import { methodName, methodPicture, STATES } from "./craft-words";
import { craftingText } from "./crafting-text";
import { INSTILLING_EMOTIONS } from "./instilling";
import KnownFacts from "./KnownFacts.vue";
import type { MethodStatus } from "./method-status";
import MethodResults from "./MethodResults.vue";
import { INSTILLING, RUNEFORGING, type CraftMethod } from "./methods";
import { activeOmens } from "./simulate";
import { canUse, type Simulator } from "./simulator";
import StepQuestion from "./StepQuestion.vue";

const props = defineProps<{ craft: Simulator; method: CraftMethod; status: MethodStatus; prices: CraftPrices; showChances?: boolean }>();
const emit = defineEmits<{ choose: [name: string | null]; useOmen: [target: string]; layout: [] }>();
const { methods, statusOf, state, context, omens, omensOf, flipOmen, changedBy, assume, stage, marking } = props.craft;

const isUsable = computed(() => canUse(props.status));
const verdict = computed(() => (props.method.name === INSTILLING && props.status.state === "maybe" ? t("Not established for this item") : t(STATES[props.status.state].words)));

/** What the method does to this item, a paragraph each. */
const effects = computed(() => {
  const { outcome, preview } = props.status;
  const recipe = preview?.materials?.map(({ name, count }) => `${count} ${name}`).join(" + ");
  return [
    { text: outcome?.info && t(outcome.info) },
    { text: outcome?.note && t(outcome.note) },
    { text: preview?.effect && craftingText(preview.effect), as: "effect" },
    { text: preview?.limit && t(preview.limit), as: "hint" },
    { text: preview?.materials && t("Recipe: {list}", { list: recipe! }) },
  ].filter(({ text }) => text);
});
/** What it takes away. The rules count every modifier: where some can't go, the question asked knows better. */
const removes = computed(() => {
  const { outcome } = props.status;
  if (!outcome?.removal || (stage.value?.type === "blocked" && outcome.removeChance !== undefined)) return undefined;
  const { text, vars } = marking.value?.removal ?? { text: outcome.removal };
  return t(text, vars);
});

/** An emotion is for jewels alone, but three of them instil what this item takes. */
const canInstil = computed(() => INSTILLING_EMOTIONS.includes(props.method.name) && canUse(statusOf(methods.find(({ name }) => name === INSTILLING)!)));

/** These are done with other things, which have the prices. */
const isPriced = computed(() => props.prices.shown && props.method.name !== RUNEFORGING && props.method.name !== INSTILLING);
/** Told apart from the method's own price where it takes more than one thing. */
const oneUse = computed(() => {
  const { name, engine: { by } } = props.method;
  if (!props.prices.shown || !isUsable.value || by === "omen" || by === "instilling") return undefined;
  const recipe = props.status.preview?.materials ?? (name === RUNEFORGING ? [] : [{ name, count: 1 }]);
  const all = [...recipe, ...activeOmens(props.method, context.value).map((omen) => ({ name: omen, count: 1 }))];
  if (all.length < 2 && !recipe.some(({ count }) => count > 1)) return undefined;
  const { total, missing } = props.prices.all(all);
  return missing.length ? t("Cost of one use: unknown, no price for {names}", { names: missing.join(", ") }) : t("Cost of one use: {price}", { price: total });
});
</script>

<template>
  <div class="detail">
    <button type="button" class="all" @click="emit('choose', null)"><AppIcon name="chevron-left" /> {{ t("All methods") }}</button>
    <h3 class="name">
      <img v-if="methodPicture(method)" :src="methodPicture(method)" alt="" />{{ methodName(method.name) }}
      <span v-if="isPriced" class="price">{{ prices.of(method.name) || t("no price") }}</span>
    </h3>
    <p v-if="method.effect">{{ t(method.effect) }}</p>
    <p v-if="method.directions" class="hint">{{ t(method.directions) }}</p>
    <p class="sign" :class="status.state">{{ STATES[status.state].sign }} {{ verdict }}</p>
    <p v-if="status.reason">{{ t(status.reason) }}</p>
    <button v-if="canInstil" type="button" class="choice" @click="emit('choose', INSTILLING)">{{ t(INSTILLING) }}</button>

    <template v-if="isUsable">
      <p v-if="removes" class="bad">{{ removes }}</p>
      <p v-for="{ text, as } in effects" :key="text" :class="as">{{ text }}</p>
      <KnownFacts :method="method" :known="state.assumptions" @tell="assume" />
    </template>

    <template v-if="omensOf.length">
      <h4>{{ t("Omens that change it") }}</h4>
      <button v-for="omen in omensOf" :key="omen.name" type="button" class="omen" :class="{ active: omens.includes(omen.name) }" :aria-pressed="omens.includes(omen.name)" @click="flipOmen(omen.name)">
        <img :src="omen.icon" alt="" />
        <span><strong>{{ omen.name }}</strong> <span v-if="prices.shown" class="price">{{ prices.of(omen.name) || t("no price") }}</span><br />{{ omen.effect }}</span>
      </button>
    </template>
    <p v-if="oneUse" class="total">{{ oneUse }}</p>

    <template v-if="changedBy.length">
      <h4>{{ t("Use it with") }}</h4>
      <button v-for="{ method: target, state: works } in changedBy" :key="target.name" type="button" class="choice" @click="emit('useOmen', target.name)">
        <span class="sign" :class="works" :title="t(STATES[works].words)">{{ STATES[works].sign }}</span> {{ target.name }}
      </button>
    </template>

    <StepQuestion :craft="craft" :prices="prices" :show-chances="showChances" @layout="emit('layout')" />
    <MethodResults :key="method.name" :method="method" :context="context" :stopped="!!state.stopped" @layout="emit('layout')" />
  </div>
</template>

<style scoped>
.all { font-size: 0.85em; }
.name { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4em; font-size: 1.05em; }
p.sign { width: auto; text-align: left; }
.effect { white-space: pre-line; }
.omen { display: flex; align-items: center; gap: 0.5em; width: 100%; margin-top: 0.2rem; padding: 0.2rem 0.4rem; font-size: 0.8em; text-align: left; }
.omen.active { border-color: #6fd08c; background: #15352a; }
.omen strong { color: #eaf0ea; }
</style>
