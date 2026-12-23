<script lang="ts">
import type { CopiedItem } from "../item/item";

/** A saved craft opened over a copied item: still there when the user comes back from the price check. */
let left: { over: CopiedItem | null; item: CopiedItem | null } | undefined;
</script>

<script setup lang="ts">
// The craft page with what the user saved of it. It is about the item that was copied, or about a saved craft opened over
// it; with neither, there is only the list of the saved ones.
import { computed, nextTick, shallowRef, useTemplateRef, watch } from "vue";
import { modData } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { prices, valueLabel } from "../market/prices";
import type { Material, SavedEntry } from "../saved/entry";
import { aboutCraft, itemLabel, mainMethod, openCraft, packCraft } from "../saved/saved-craft";
import SavedList from "../saved/SavedList.vue";
import AdvancedCrafting from "./AdvancedCrafting.vue";
import { craftSessions, currentState, stepsCost } from "./craft-session";
import { methodName } from "./craft-words";

const props = defineProps<{ item: CopiedItem | null; units?: string[]; showChances?: boolean }>();
const emit = defineEmits<{ layout: []; back: [] }>();

const saved = shallowRef(left?.over === props.item ? left.item : null);
watch(saved, (item) => { left = { over: props.item, item }; });
watch(() => props.item, () => { saved.value = null; });
const item = computed(() => saved.value ?? props.item);

const page = useTemplateRef<InstanceType<typeof AdvancedCrafting>>("page");
const session = computed(() => page.value?.session);
/** After the steps. */
const now = computed(() => (session.value ? currentState(session.value).item : item.value));
const facts = computed(() => (now.value ? [now.value.name, now.value.baseType, t(now.value.rarity), now.value.itemLevel && `ilvl ${now.value.itemLevel}`].filter(Boolean).join(" · ") : ""));

// ---- For the list of the saved ones

const suggested = computed(() => {
  if (!session.value) return "";
  const main = mainMethod(session.value);
  return [itemLabel(session.value.start.item), ...(main ? [methodName(main)] : [])].join(": ");
});
/** The item can be copied again: only what the user did to it would be lost. */
function work(): string {
  if (!page.value) return "";
  const { session: { start, steps }, draft } = page.value;
  const { marks } = draft();
  return steps.length + marks.length ? JSON.stringify([start, steps, marks]) : "";
}
async function open({ data, version }: SavedEntry) {
  const read = openCraft(data, version, modData);
  if (!read) return null;
  // The steps go by their item: those done on the copied one are still there.
  const over = read.session.start.item;
  craftSessions.set(over, read.session);
  saved.value = over;
  await nextTick();
  await page.value?.prepare(read.draft);
  return read.problems;
}
function cost(materials: Material[]): string {
  if (!props.units?.length) return "";
  const { total, missing } = stepsCost([{ materials }], prices.snapshot?.values);
  if (!total) return t("price unknown");
  const price = valueLabel(total, props.units);
  return missing.length ? t("{price}, some prices missing", { price }) : price;
}
</script>

<template>
  <section>
    <h2>{{ t("Advanced Crafting") }}</h2>
    <p v-if="facts" class="facts">{{ facts }}</p>
    <SavedList
      kind="craft" :suggested="suggested" :about="session ? aboutCraft(session) : null" :pack="() => packCraft(page!.session, page!.draft())" :work="work" :open="open" :cost="cost"
      :unfolded="!item" :leave="saved && props.item ? t('Back to the copied item') : undefined" @leave="saved = null" @layout="emit('layout')"
    />
    <AdvancedCrafting v-if="item" ref="page" :item="item" :units="units" :show-chances="showChances" :saved="!!saved" @back="emit('back')" @layout="emit('layout')" />
    <template v-else>
      <p>{{ t("No item copied: open a saved craft above, or put the cursor over an item in the game and press the shortcut again.") }}</p>
      <button type="button" @click="emit('back')">{{ t("Close Advanced Crafting") }}</button>
    </template>
  </section>
</template>

<style scoped>
section { color: #c0cdca; }
h2 { margin: 0; color: #ffcf70; font-size: 1.15em; }
p { margin: 0.4rem 0; font-size: 0.85em; line-height: 1.4; }
.facts { margin: 0.1rem 0 0.4rem; color: #9db0b0; }
button { padding: 0.25rem 0.7rem; font: inherit; font-size: 0.85em; color: #c0cdca; background: #17262a; border: 1px solid #46626a; border-radius: 4px; cursor: pointer; }
</style>
