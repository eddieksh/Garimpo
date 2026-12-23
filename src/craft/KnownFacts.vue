<script setup lang="ts">
// What a method depends on and the copied item doesn't tell: the user can.
import { computed } from "vue";
import { t } from "../i18n/i18n";
import { numberIn } from "../ui/field";
import type { CraftMethod } from "./methods";
import type { UtilityAssumptions } from "./utility-crafting";

const props = defineProps<{ method: CraftMethod; known: UtilityAssumptions }>();
const emit = defineEmits<{ tell: [known: UtilityAssumptions] }>();
const say = (text: string) => text;

type Counted = "socketLimit" | "emptySockets";
type Ticked = "augmentRestrictionsChecked" | "benchUnlocked";
const COUNTED: Record<Counted, string> = { socketLimit: say("Most sockets this item can have"), emptySockets: say("Empty sockets now") };
const TICKED: Record<Ticked, string> = {
  augmentRestrictionsChecked: say("The item and my character can still use this augment"),
  benchUnlocked: say("I have unlocked this recipe at the Anvil"),
};
const AUGMENTS = ["runes", "soulcores", "idols", "augments"];

const asked = computed((): { counted: Counted[]; ticked: Ticked[] } | undefined => {
  const { name, engine: { by }, family } = props.method;
  if (name === "Artificer's Orb") return { counted: ["socketLimit", "emptySockets"], ticked: [] };
  if (by === "runeforging") return { counted: [], ticked: ["benchUnlocked"] };
  if (by === "utility" && AUGMENTS.includes(family)) return { counted: ["emptySockets"], ticked: ["augmentRestrictionsChecked"] };
  return undefined;
});
</script>

<template>
  <fieldset v-if="asked" class="assumptions">
    <h4>{{ t("Your assumptions: the copied item doesn't say this") }}</h4>
    <label v-for="fact in asked.counted" :key="fact">{{ t(COUNTED[fact]) }} <input type="number" min="0" step="1" :value="known[fact] ?? ''" @change="emit('tell', { [fact]: numberIn($event) })" /></label>
    <label v-for="fact in asked.ticked" :key="fact"><input type="checkbox" :checked="known[fact]" @change="emit('tell', { [fact]: ($event.target as HTMLInputElement).checked })" /> {{ t(TICKED[fact]) }}</label>
  </fieldset>
</template>

<style scoped>
fieldset { min-width: 0; margin: 0.4rem 0; padding: 0 0.5rem 0.4rem; border: 1px solid #2b3d42; border-radius: 4px; }
label { margin-top: 0.25rem; }
</style>
