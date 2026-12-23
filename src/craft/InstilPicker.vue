<script setup lang="ts">
// Which passive skill an amulet is instilled with: found by its words, or by the emotions the user has. The one opened
// shows what each of its emotions costs, and can be added as a step.
import { computed, ref, watch } from "vue";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import type { Material } from "../saved/entry";
import { textIn } from "../ui/field";
import EmotionSlots from "./EmotionSlots.vue";
import { emotionMaterials, INSTIL_PASSIVES, instilledLimit, instilledOn, INSTILLING_SOURCE, otherOrders, searchPassives, withEmotions, type InstilPassive } from "./instilling";
import { INSTIL_REPLACES } from "./simulate";

const props = defineProps<{
  item: CopiedItem;
  /** That one takes the place of another is said elsewhere already. */
  told?: boolean;
  /** Whether prices are shown at all. */
  priced?: boolean;
  priceOf: (name: string) => string;
  /** "": one of them has no price. */
  costOf: (materials: Material[]) => string;
}>();
const emit = defineEmits<{ pick: [passive: InstilPassive]; layout: [] }>();

// ---- What the item has

const has = computed(() => instilledOn(props.item));
const replaces = computed(() => !props.told && has.value.length > 0 && has.value.length >= instilledLimit(props.item));
/** Two passives may have the name the item says: then neither is known to be there. */
const isThere = ({ skill }: InstilPassive) => has.value.some(({ passives }) => passives.length === 1 && passives[0]!.skill === skill);

// ---- What it could have

const AT_ONCE = 20;
const words = ref("");
const emotions = ref<string[]>([]);
const exact = computed(() => withEmotions(emotions.value));
/** Only once all three are there. */
const others = computed(() => otherOrders(emotions.value));
const found = computed(() => searchPassives([...exact.value, ...others.value], words.value));

const count = ref(AT_ONCE);
const opened = ref<number>();
watch([words, emotions], () => { count.value = AT_ONCE; });
watch([words, emotions, () => props.item], () => { opened.value = undefined; });
watch([words, emotions, opened, count], () => emit("layout"), { flush: "post" });

const tagsOf = (passive: InstilPassive) => [
  passive.only && t("Not on the passive tree"), isThere(passive) && t("Already on the item"), others.value.includes(passive) && t("Other order"),
].filter((tag) => tag !== false);
const priceIn = (name: string) => (props.priced ? props.priceOf(name) : "");
</script>

<template>
  <div class="instil">
    <div v-if="has.length" class="has">
      <h4>{{ t("Instilled now") }}</h4>
      <template v-for="{ index, name, passives } in has" :key="index">
        <p v-if="!passives.length"><b>{{ name }}</b> · {{ t("Not in Garimpo's data: its effect and its emotions aren't known.") }}</p>
        <p v-for="passive in passives" :key="passive.skill"><b>{{ name }}</b> · {{ passive.effect.replace(/\n/g, " / ") }} · {{ passive.emotions.join(" → ") }}</p>
        <p v-if="passives.length > 1">{{ t("Several passive skills have this name: the item doesn't say which one it has.") }}</p>
      </template>
      <p v-if="replaces" class="careful">{{ t(INSTIL_REPLACES) }}</p>
    </div>

    <h4>{{ t("Which passive skill is instilled?") }}</h4>
    <input type="search" :value="words" :placeholder="t('Search a passive skill, by name or effect…')" :aria-label="t('Search a passive skill, by name or effect…')" @input="words = textIn($event)" />
    <p>{{ t("Or place the emotions, in order, to see what they give: the order matters.") }}</p>
    <EmotionSlots v-model="emotions" :price-of="priceIn" />
    <p v-if="emotions.length === 3 && !exact.length" class="careful">{{ t(others.length ? "No passive skill takes these three emotions in this order. In another order, they give:" : "No passive skill takes these three emotions, in any order.") }}</p>

    <p role="status">{{ t("{n} passive skills of {total}", { n: found.length, total: INSTIL_PASSIVES.length }) }}</p>
    <article v-for="passive in found.slice(0, count)" :key="passive.skill" :class="{ opened: opened === passive.skill }">
      <button type="button" class="passive" :aria-expanded="opened === passive.skill" @click="opened = opened === passive.skill ? undefined : passive.skill">
        <span class="top">
          <b>{{ passive.name }}</b><small v-for="tag in tagsOf(passive)" :key="tag">{{ tag }}</small>
          <span v-if="priced" class="price">{{ costOf(emotionMaterials(passive)) || t("price unknown") }}</span>
        </span>
        <span class="effect">{{ passive.effect }}</span>
        <span class="emotions">{{ passive.emotions.join(" → ") }}</span>
      </button>
      <div v-if="opened === passive.skill" class="more-of-it">
        <template v-if="priced"><span v-for="({ name, count: times }, place) in emotionMaterials(passive)" :key="place">{{ times > 1 ? `${times} × ` : "" }}{{ name }} <span class="price">{{ priceOf(name) || t("no price") }}</span></span></template>
        <button v-if="!isThere(passive)" type="button" class="apply" @click="emit('pick', passive)">{{ t("Add this step") }}</button>
      </div>
    </article>
    <button v-if="found.length > count" type="button" class="next" @click="count += AT_ONCE">{{ t("Show {n} more", { n: Math.min(AT_ONCE, found.length - count) }) }}</button>
    <p>{{ t("Recipes: GGG's own passive tree data {version}, of {date}. The game's text sets no condition on the amulet's rarity.", INSTILLING_SOURCE) }}</p>
  </div>
</template>

<style scoped>
.instil > p, .has > p { margin: 0.3rem 0; font-size: 0.8em; line-height: 1.4; color: #9db0b0; }
.instil .careful { color: #f2b84b; }
b { color: #eaf0ea; }
input { box-sizing: border-box; width: 100%; padding: 0.25rem 0.6rem; font-size: 0.9em; }
article { margin-top: 0.3rem; border: 1px solid #2b3d42; border-radius: 4px; }
article.opened { border-color: #6fd08c; }
.passive { display: grid; gap: 0.1rem; width: 100%; padding: 0.3rem 0.6rem; font-size: 0.85em; line-height: 1.35; text-align: left; border: 0; }
.top { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 0.5em; }
.top small { padding: 0 0.35em; color: #ffcf70; border: 1px solid #887448; border-radius: 3px; }
.top .price { margin-left: auto; }
.effect { white-space: pre-line; overflow-wrap: anywhere; color: var(--can-roll, #c0cdca); }
.emotions { font-size: 0.92em; color: #9db0b0; }
.more-of-it { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.9rem; padding: 0.35rem 0.6rem; font-size: 0.8em; border-top: 1px solid #2b3d42; }
.apply { margin-left: auto; }
.next { margin-top: 0.4rem; font-size: 0.85em; }
</style>
