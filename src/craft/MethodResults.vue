<script setup lang="ts">
// What a method gives to each type of item, and the recipes known for it. The item's own come first.
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { CraftContext } from "./craft-item";
import { sideWords } from "./craft-words";
import { craftingText } from "./crafting-text";
import { anvilRecipes, methodTargets, type CraftMethod } from "./methods";

const props = defineProps<{ method: CraftMethod; context: CraftContext; stopped: boolean }>();
const emit = defineEmits<{ layout: [] }>();

const targets = computed(() => {
  const { itemClass, baseName } = props.context;
  const all = methodTargets(props.method).map(({ classes, bases, text, side }) => {
    const isMine = !!itemClass && classes.includes(itemClass) && (!bases || (!!baseName && bases.includes(baseName)));
    return {
      isMine,
      // With no item type it is a description, of ours: the rest is the game's.
      lines: (classes.length ? text : craftingText(text)).split("\n"),
      side: side && sideWords(side, isMine && !props.stopped ? props.context : undefined),
      where: (bases ?? classes).join(", "),
    };
  });
  return [...all.filter(({ isMine }) => isMine), ...all.filter(({ isMine }) => !isMine)];
});

const recipes = computed(() => {
  const { engine } = props.method;
  if (engine.by !== "runeforging") return [];
  return anvilRecipes(engine.material).map(({ inputUnique, input, outputUnique, output, materials }) => ({
    text: `${[inputUnique, input].filter(Boolean).join(" ")} → ${outputUnique || output}`,
    materials: materials.map(({ name, count }) => `${count} ${name}`).join(" + "),
  }));
});
const isOpen = ref(false);
function flip() {
  isOpen.value = !isOpen.value;
  emit("layout");
}
</script>

<template>
  <div v-if="targets.length" class="targets">
    <h4>{{ t("What it gives, by item type") }}</h4>
    <ul>
      <li v-for="({ isMine, lines, side, where }, place) in targets" :key="place" :class="{ mine: isMine }">
        <div v-for="(line, at) in lines" :key="at">{{ line }}</div>
        <span v-if="side" class="kind">{{ side }}</span> <small>{{ where }}</small>
      </li>
    </ul>
  </div>
  <div v-if="recipes.length">
    <button type="button" class="recipes" :aria-expanded="isOpen" @click="flip"><AppIcon :name="isOpen ? 'chevron-down' : 'chevron-right'" /> {{ t("Verified recipes") }} ({{ recipes.length }})</button>
    <ul v-if="isOpen">
      <li v-for="({ text, materials }, place) in recipes" :key="place"><div>{{ text }}</div><small>{{ materials }}</small></li>
    </ul>
  </div>
</template>

<style scoped>
li { padding: 0.15rem 0; font-size: 0.88em; line-height: 1.3; overflow-wrap: anywhere; }
small { color: #9db0b0; }
.mine { color: #6fd08c; }
.recipes { width: 100%; margin-top: 0.4rem; color: #eaf0ea; font-size: 0.9em; text-align: left; }
</style>
