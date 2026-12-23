<script setup lang="ts">
// A picked currency: its grades and omens, what it costs and what happens to the item.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import { prices } from "../market/prices";
import type { Bench, Use } from "./bench";
import { omensFor, type GradeDef } from "./currencies";

const props = defineProps<{ bench: Bench; use: Use; priced: boolean }>();
const { itemClass, omens, gradesOf, iconOf, priceOf, materialOf, activeOmens, costOf, pickGrade, pickOmen } = props.bench;

const id = computed(() => props.use.currency.id);
const outcome = computed(() => props.use.outcome);
/** A currency that is a family of items shows those it takes for this one. */
const materials = computed(() => outcome.value.materials);
const price = computed(() => priceOf(materialOf(props.use)));
const possibleOmens = computed(() => omensFor(id.value, itemClass.value));
const active = computed(() => activeOmens(props.use));
/** With an omen, the price of the currency isn't what it costs. (An essence has its own, in its list.) */
const total = computed(() => {
  if (!active.value.length || !props.priced || outcome.value.essences) return "";
  const cost = costOf(props.use);
  return cost ? t("Total: {price}", { price: cost }) : t("Total unavailable: one or more prices are missing.");
});
function limitOf({ tip, minLevel, maxItemLevel }: GradeDef): string {
  const only = maxItemLevel ? t("Only on items of level {level} or less", { level: maxItemLevel }) : "";
  if (tip) return [t(tip), only].filter(Boolean).join("\n");
  return minLevel ? t("Only modifiers of level {level} or more", { level: minLevel }) : only;
}
</script>

<template>
  <article>
    <header>
      <template v-if="materials"><img v-for="material in materials" :key="material.name" :src="material.icon" :title="material.name" alt="" /></template>
      <img v-else :src="iconOf(id)" alt="" />
      <div>
        <strong>{{ materials ? materials.map(({ name }) => name).join(" / ") : t(use.currency.name) }}</strong>
        <span v-if="price" class="price" :title="t('Price on poe.ninja ({league})', { league: prices.snapshot?.league ?? '' })">{{ price }}</span>
        <small>{{ t(use.currency.effect) }}</small>
      </div>
      <span v-if="gradesOf(id).length" class="grades">
        <button v-for="grade in gradesOf(id)" :key="grade.id" type="button" :aria-pressed="use.grade === grade.id" :title="limitOf(grade)" @click="pickGrade(id, grade.id)">
          {{ t(grade.label) }}<i v-if="grade.minLevel">{{ grade.minLevel }}+</i><i v-else-if="grade.maxItemLevel">≤{{ grade.maxItemLevel }}</i>
        </button>
      </span>
    </header>
    <div v-if="possibleOmens.length" class="omens">
      <small>{{ t("Omens:") }}</small>
      <button v-for="omen in possibleOmens" :key="omen.name" type="button" :aria-pressed="omens.includes(omen.name)" :title="`${omen.name}\n${omen.effect}`" @click="pickOmen(omen.name)">
        <img :src="omen.icon" :alt="omen.name" />
      </button>
      <small v-for="{ name } in active" :key="name" class="active">{{ name.replace("Omen of ", "") }} <span class="price">{{ priceOf(name) }}</span></small>
      <b v-if="total" class="total">{{ total }}</b>
    </div>
    <p v-if="outcome.error" class="refused">{{ t(outcome.error) }}</p>
    <template v-else>
      <p v-if="outcome.bone" class="bone"><img :src="outcome.bone.icon" alt="" /> {{ t("Use: {bone}", { bone: outcome.bone.name }) }}</p>
      <p v-if="outcome.removal" class="removal">{{ t(outcome.removal) }}</p>
      <p v-if="outcome.note"><small>{{ t(outcome.note) }}</small></p>
      <p v-if="outcome.info">{{ t(outcome.info) }}</p>
    </template>
  </article>
</template>

<style scoped>
article { margin: 0.3em 0 0.2em; padding: 0.4em 0.55em; border: 1px solid #2b3d42; border-radius: 4px; background: rgb(255 255 255 / 0.02); }
header, .grades, .omens { display: flex; flex-wrap: wrap; align-items: center; }
header { gap: 0.5em; }
header > img { width: 2em; height: 2em; }
/* Too narrow for both: the grades go under the name. */
header > div { flex: 1 1 14em; min-width: 0; }
small { color: #9db0b0; font-size: 0.85em; }
header small { display: block; }
strong { margin-right: 0.5em; }
.price { color: #e0c36a; font-size: 0.9em; white-space: nowrap; }

.grades { gap: 0.3em; }
button { border: 1px solid #365057; border-radius: 4px; background: #17262a; color: #c0cdca; font: inherit; cursor: pointer; }
button[aria-pressed="true"] { border-color: #6fd08c; background: #15352a; color: #6fd08c; }
.grades button { padding: 0.15em 0.6em; font-size: 0.85em; }
i { margin-left: 0.3em; font-style: normal; opacity: 0.65; }

.omens { gap: 0.25em; margin-top: 0.35em; }
.omens button { width: 1.8em; height: 1.8em; padding: 0.1em; }
.omens img { display: block; width: 100%; height: 100%; object-fit: contain; }
.omens button:not([aria-pressed="true"]) img { filter: grayscale(0.7); opacity: 0.7; }
.active { margin-left: 0.3em; color: #6fd08c; }
.total { margin-left: auto; color: #e8c872; }

p { margin: 0.25em 0 0; color: #c0cdca; font-size: 0.9em; }
.bone img { width: 1.5em; height: 1.5em; vertical-align: middle; }
.removal { color: var(--destructive, #e05a4f); }
.refused { color: #e07a5f; }
</style>
