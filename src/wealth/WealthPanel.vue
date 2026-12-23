<script setup lang="ts">
// What the user's Currency tabs are worth, how it grows, and what is in each. They are read from the screen, when
// the user presses the button.
import { computed, ref } from "vue";
import { t } from "../i18n/i18n";
import type { Settings } from "../options/settings";
import ConfirmStrip from "../ui/ConfirmStrip.vue";
import { moment } from "./format";
import ReadSteps from "./ReadSteps.vue";
import TabChooser from "./TabChooser.vue";
import TabTable from "./TabTable.vue";
import { useWealth } from "./wealth";
import WealthChart from "./WealthChart.vue";
import WealthSummary from "./WealthSummary.vue";

const props = defineProps<{ settings: Settings | null; pinned?: boolean }>();
const emit = defineEmits<{ chatOptions: []; playedSending: []; playedFinished: [] }>();
const wealth = useWealth(props, { inFront: () => emit("playedSending"), done: () => emit("playedFinished") });
const { error, doing, isDamaged, isEmpty, look, setLook, league, tabs, nameOf, chosen, choose, add, remove, removeAll, last, total, curve, rate, exported } = wealth;

/** What to do next, where nothing was read yet. */
const hint = computed(() => {
  if (isDamaged.value) return "";
  if (!tabs.value.length) return t("Name your Currency tab once. Then open it in the game and click Refresh.");
  return last.value ? "" : t("Open the tab in the game, then click Refresh.");
});
const read = computed(() => tabs.value.filter(({ id }) => last.value?.readings[id]));

/** To be lost if the user says yes: a tab, or everything. */
const losing = ref<{ tab?: string }>();
const question = computed(() => {
  const { tab } = losing.value ?? {};
  return tab ? { text: t("Remove “{name}” and its history?", { name: nameOf(tab) }), yes: t("Remove") } : { text: t("Delete all Wealth data, in every league?"), yes: t("Delete") };
});
function lose() {
  const { tab } = losing.value!;
  losing.value = undefined;
  if (tab) remove(tab);
  else removeAll();
}

function saveCopy() {
  const link = document.createElement("a");
  link.download = "garimpo-patrimonio.json";
  link.href = URL.createObjectURL(new Blob([exported()], { type: "application/json" }));
  link.click();
  URL.revokeObjectURL(link.href);
}
</script>

<template>
  <section class="wealth" :aria-busy="!!doing">
    <header>
      <h1>{{ t("Wealth") }}</h1>
      <span v-if="league" class="dim" :title="t('Chosen in Options')">{{ league }}</span>
    </header>
    <WealthSummary v-if="last && total" :total="total" :at="last.at" :rate="rate" :tab="'tabId' in rate && tabs.length > 1 ? nameOf(rate.tabId) : undefined" />

    <TabChooser :tabs="tabs" :chosen="chosen" :disabled="!!doing || isDamaged || !league" :add="add" @choose="choose" @remove="(tab) => (losing = { tab })" />
    <ReadSteps v-if="tabs.length" :wealth="wealth" :pinned="pinned" @options="emit('chatOptions')" />
    <p v-if="hint" class="dim">{{ hint }}</p>
    <ConfirmStrip v-if="losing" :key="losing.tab" :question="question.text" :action="question.yes" @yes="lose" @no="losing = undefined" />
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <WealthChart :points="curve" :color="look.color" :usual="settings?.textColors?.priceBars ?? '#4f8f7b'" @color="(color) => setLook({ color })" />
    <template v-if="last">
      <TabTable v-for="{ id, name } in read" :key="id" :point="last" :tab-id="id" :name="name" :order="look.order" @order="(order) => setLook({ order })" />
      <p v-if="last.quote" class="dim">{{ t("Prices: poe.ninja, {time}", { time: moment(last.quote.fetchedAt) }) }}</p>
    </template>
    <footer v-if="!isEmpty">
      <button type="button" class="small export" @click="saveCopy">{{ t("Export") }}</button>
      <button type="button" class="small delete-all" :disabled="!!doing" @click="losing = {}">{{ t("Delete all…") }}</button>
    </footer>
  </section>
</template>

<style>
.wealth { max-width: 60rem; color: #eaf0ea; line-height: 1.45; }
.wealth h1, .wealth h2 { margin: 0; color: #f2b84b; font-size: 1rem; }
.wealth h1 { font-size: 1.25rem; }
.wealth .dim { color: #9db0b0; font-size: 0.9em; }
.wealth .error { color: #ff8a7e; overflow-wrap: anywhere; }
.wealth button { padding: 0.3rem 0.8rem; border: 1px solid #46626a; border-radius: 5px; background: #2b3d42; color: #eaf0ea; font: inherit; cursor: pointer; }
.wealth button:hover:not(:disabled) { border-color: #6d8e97; }
.wealth button:disabled { opacity: 0.6; cursor: default; }
.wealth .small { padding: 0.15rem 0.6rem; font-size: 0.85em; }
.wealth .danger { border-color: #e0574a; background: #a03a30; }
.wealth :is(button, input, summary):focus-visible { outline: 2px solid #f2b84b; outline-offset: 2px; }
</style>
<style scoped>
header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.2rem 0.7rem; margin-bottom: 0.6rem; }
p { margin: 0.2rem 0 0.6rem; }
footer { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 1rem; }
</style>
