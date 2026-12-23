<script setup lang="ts">
// The options: their sections beside the one that is open. A search shows every section that has the text, one below the
// other. `startSearch`: something elsewhere leads to one of them.
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, useTemplateRef, watch, type Component } from "vue";
import { t } from "../i18n/i18n";
import { remembered } from "../shell/remembered";
import AppIcon from "../ui/AppIcon.vue";
import AboutSettings from "./AboutSettings.vue";
import BackupSettings from "./BackupSettings.vue";
import ChatCommandSettings from "./ChatCommandSettings.vue";
import CurrencySettings from "./CurrencySettings.vue";
import ExperimentalSettings from "./ExperimentalSettings.vue";
import ItemCheckSettings from "./ItemCheckSettings.vue";
import LeagueSetting from "./LeagueSetting.vue";
import MapCheckSettings from "./MapCheckSettings.vue";
import OverlaySettings from "./OverlaySettings.vue";
import PriceSettings from "./PriceSettings.vue";
import ProfileSettings from "./ProfileSettings.vue";
import ShortcutSettings from "./ShortcutSettings.vue";
import TradeSettings from "./TradeSettings.vue";
import WindowSettings from "./WindowSettings.vue";
import { linesWith, plain } from "./option-search";

const props = defineProps<{ startSearch?: { text: string } | null }>();
const say = (text: string) => text;

interface Section { id: string; title: string; page: Component; beta?: boolean }
const GROUPS: { title: string; sections: Section[] }[] = [
  {
    title: "Garimpo",
    sections: [
      { id: "shortcuts", title: say("Shortcuts"), page: ShortcutSettings },
      { id: "window", title: say("Language and window"), page: WindowSettings },
      { id: "backup", title: say("Backup"), page: BackupSettings },
      { id: "about", title: say("About"), page: AboutSettings },
    ],
  },
  {
    title: say("In the game"),
    sections: [
      { id: "overlay", title: say("Overlay"), page: OverlaySettings },
      { id: "currencies", title: say("Currency bar"), page: CurrencySettings },
      { id: "experimental", title: say("Experimental"), page: ExperimentalSettings, beta: true },
      { id: "chat", title: say("Chat commands"), page: ChatCommandSettings },
    ],
  },
  {
    title: say("Market"),
    sections: [
      { id: "trade", title: say("Price check"), page: TradeSettings },
      { id: "prices", title: say("Prices"), page: PriceSettings },
    ],
  },
  {
    title: say("My build"),
    sections: [
      { id: "profiles", title: say("Build profiles"), page: ProfileSettings },
      { id: "items", title: say("Item check"), page: ItemCheckSettings },
      { id: "maps", title: say("Map check"), page: MapCheckSettings },
    ],
  },
];
const SECTIONS = GROUPS.flatMap(({ sections }) => sections);

const chosen = remembered("section", "shortcuts");
const open = computed(() => SECTIONS.find(({ id }) => id === chosen.value) ?? SECTIONS[0]!);
const search = ref("");
const wanted = computed(() => plain(search.value));

/** A page is made when it is first needed; for a search, all are. */
const made = reactive(new Set<string>());
watch([open, wanted], () => { for (const { id } of wanted.value ? SECTIONS : [open.value]) made.add(id); }, { immediate: true });

function choose(id: string) {
  search.value = "";
  chosen.value = id;
  pages.value?.closest("main")?.scrollTo(0, 0);
}

// ---- Search

const pages = useTemplateRef<HTMLElement>("pages");
/** By section, the lines that have the text. */
const found = ref(new Map<string, Element[]>());
const lines = computed(() => [...found.value.values()].flat());
const at = ref(0);
const shows = (id: string) => (wanted.value ? found.value.has(id) : open.value.id === id);

function look() {
  const now = new Map<string, Element[]>();
  if (wanted.value) for (const page of pages.value?.querySelectorAll<HTMLElement>("[data-section]") ?? []) {
    const title = page.querySelector(".title")!;
    const has = linesWith(page.querySelector(".page")!, wanted.value);
    if (has.length || plain(title.textContent ?? "").includes(wanted.value)) now.set(page.dataset.section!, has.length ? has : [title]);
  }
  const before = lines.value;
  found.value = now;
  if (before.length === lines.value.length && before.every((line, place) => line === lines.value[place])) return;
  for (const line of before) line.classList.remove("found", "found-now");
  for (const line of lines.value) line.classList.add("found");
  // The sections that have none go first, or the scroll would end elsewhere.
  void nextTick(() => goTo(0));
}
function goTo(place: number) {
  const count = lines.value.length;
  if (!count) return;
  lines.value[at.value]?.classList.remove("found-now");
  at.value = (place + count) % count;
  const line = lines.value[at.value]!;
  line.classList.add("found-now");
  line.scrollIntoView({ block: "center" });
}
watch(wanted, look, { flush: "post" });
/** The pages fill in once they have the settings. */
const filled = new MutationObserver(() => { if (wanted.value) look(); });
onMounted(() => filled.observe(pages.value!, { childList: true, characterData: true, subtree: true }));
onUnmounted(() => filled.disconnect());
watch(() => props.startSearch, (start) => { if (start) search.value = start.text; }, { immediate: true });
</script>

<template>
  <div class="options">
    <nav>
      <div v-for="group in GROUPS" :key="group.title">
        <h2>{{ t(group.title) }}</h2>
        <button v-for="{ id, title, beta } in group.sections" :key="id" :class="{ open: shows(id) }" :aria-current="shows(id) ? 'true' : undefined" @click="choose(id)">
          {{ t(title) }}<small v-if="beta">{{ t("beta") }}</small>
        </button>
      </div>
    </nav>
    <div class="content">
      <div class="search">
        <input
          v-model="search" type="search" :placeholder="t('Search the options…')" :aria-label="t('Search the options')"
          @keydown.enter.prevent="goTo(at + ($event.shiftKey ? -1 : 1))" @keydown.esc="search = ''"
        />
        <template v-if="wanted">
          <span role="status">{{ lines.length ? `${at + 1} / ${lines.length}` : t("Nothing found") }}</span>
          <template v-if="lines.length > 1">
            <button :title="t('Previous result (Shift + Enter)')" @click="goTo(at - 1)"><AppIcon name="chevron-up" /></button>
            <button :title="t('Next result (Enter)')" @click="goTo(at + 1)"><AppIcon name="chevron-down" /></button>
          </template>
        </template>
      </div>
      <LeagueSetting v-if="!wanted && ['trade', 'prices'].includes(open.id)" />
      <div ref="pages">
        <template v-for="{ id, title, page } in SECTIONS" :key="id">
          <article v-if="made.has(id)" v-show="shows(id)" :data-section="id">
            <h2 class="title">{{ t(title) }}</h2>
            <div class="page"><component :is="page" /></div>
          </article>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.options { display: grid; grid-template-columns: 12.5rem minmax(0, 1fr); gap: 1.6rem; align-items: start; }
nav { position: sticky; top: 0; display: grid; gap: 0.9rem; }
nav h2 { margin: 0 0 0.25rem; padding: 0 0.7rem; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.05em; color: #6d8e97; }
nav button { display: block; width: 100%; padding: 0.35rem 0.7rem; font: inherit; text-align: left; color: #c0cdca; background: none; border: 0; border-left: 2px solid transparent; border-radius: 0 6px 6px 0; cursor: pointer; }
nav button:hover { background: #17262a; }
nav button.open { color: #2fd6a6; background: #13282a; border-color: #2fd6a6; }
nav button:focus-visible { outline: 2px solid #f2b84b; outline-offset: -2px; }
nav small { margin-left: 0.4rem; padding: 0 0.3rem; font-size: 0.7rem; border: 1px solid; border-radius: 3px; }
.search { position: sticky; top: -1.4rem; z-index: 5; display: flex; align-items: center; gap: 0.5rem; padding: 0.4rem 0; background: #101c1f; }
.search input { flex: 1; max-width: 28rem; padding: 0.4rem 0.7rem; font: inherit; color: #eaf0ea; background: #17262a; border: 1px solid #2b3d42; border-radius: 6px; }
.search input:focus { outline: none; border-color: #2fd6a6; }
.search span { font-size: 0.85em; color: #84989a; }
.search button { padding: 0.2rem 0.5rem; color: #c0cdca; background: #17262a; border: 1px solid #2b3d42; border-radius: 4px; cursor: pointer; }
article { margin-top: 0.6rem; }
article + article { padding-top: 0.6rem; }
.title { margin: 0 0 0.5rem; font-size: 1.15rem; color: #f2b84b; }
/* A page has the same title when it is elsewhere. */
.page :deep(> section) { margin-top: 0; }
.page :deep(> section > h2:first-child) { display: none; }
.options :deep(.found) { background: #f2b84b14; border-radius: 3px; }
.options :deep(.found-now) { background: #f2b84b33; outline: 1px solid #f2b84b; outline-offset: 2px; }
@media (max-width: 760px) {
  .options { grid-template-columns: minmax(0, 1fr); gap: 0.6rem; }
  nav { position: static; display: flex; flex-wrap: wrap; gap: 0.2rem; }
  nav > div { display: contents; }
  nav h2 { display: none; }
  nav button { width: auto; border-left: 0; border-radius: 6px; }
}
</style>
