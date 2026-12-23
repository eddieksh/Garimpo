<script setup lang="ts">
// Every crafting method there is, tried on a copy of the item: beside it, the list of them or the one chosen.
import { computed, nextTick, ref, watch } from "vue";
import { t } from "../i18n/i18n";
import type { CopiedItem } from "../item/item";
import AppIcon from "../ui/AppIcon.vue";
import "./craft-form.css";
import { craftPrices } from "./craft-prices";
import { useMethodSearch } from "./method-search";
import MethodList from "./MethodList.vue";
import MethodPage from "./MethodPage.vue";
import SimulatedItem from "./SimulatedItem.vue";
import { useSimulator } from "./simulator";

const props = defineProps<{ item: CopiedItem; units?: string[]; showChances?: boolean; /** Opened from the saved ones. */ saved?: boolean }>();
const emit = defineEmits<{ layout: []; back: [] }>();

const craft = useSimulator(props);
const { session, context, omens, chosen, method, status, stage, marks, marking, draft, useOmenWith } = craft;
const search = useMethodSearch(craft);
const prices = computed(() => craftPrices(props.units));

/** Where the window is narrow the item is above the methods: what the user has to look at next is brought up. */
const itemSide = ref<HTMLElement>();
const methodSide = ref<HTMLElement>();
async function show(change: () => unknown) {
  await change();
  await nextTick();
  (marking.value ? itemSide : methodSide).value?.scrollIntoView?.({ block: "nearest" });
}
const choose = (name: string | null) => show(() => { chosen.value = name; });
const prepare = (...saved: Parameters<typeof craft.prepare>) => show(() => craft.prepare(...saved));
defineExpose({ session, draft, prepare });

watch([session, chosen, omens, stage, marks], () => emit("layout"), { flush: "post" });
</script>

<template>
  <section class="craft">
    <p class="hint">{{ t("A simulation on a copy of the item: nothing is done in the game. You choose the result of each step.") }}</p>
    <p v-if="context.blocked" class="warn">{{ t(context.blocked) }} {{ t("You can still browse every method below.") }}</p>
    <p v-else-if="context.unsure" class="warn">{{ t(context.unsure) }}</p>
    <div class="columns">
      <div ref="itemSide" class="side"><SimulatedItem :craft="craft" :prices="prices" :saved="saved" /></div>
      <div ref="methodSide" class="main">
        <MethodPage v-if="method && status" :craft="craft" :method="method" :status="status" :prices="prices" :show-chances="showChances" @choose="choose" @use-omen="(target) => show(() => useOmenWith(target))" @layout="emit('layout')" />
        <MethodList v-else :search="search" :prices="prices" @choose="choose" @layout="emit('layout')" />
      </div>
    </div>
    <p class="buttons"><button type="button" @click="emit('back')"><AppIcon name="chevron-left" /> {{ t("Close Advanced Crafting") }}</button></p>
  </section>
</template>

<style scoped>
.main { min-width: 0; margin-top: 0.5rem; padding-top: 0.3rem; border-top: 1px solid #2b3d42; scroll-margin-top: 4em; }
@container (min-width: 46em) {
  .columns { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 0 1em; }
  .side { padding-right: 1em; border-right: 1px solid #2b3d42; }
  .main { margin-top: 0; border-top: 0; }
}
</style>
