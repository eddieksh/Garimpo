<script setup lang="ts">
// The Item view: the last item copied in the game, or how to copy one.
import { computed, ref, watch } from "vue";
import { modData, modDataVersion } from "../data/mod-data";
import { t } from "../i18n/i18n";
import { readItem } from "./item";
import { scoreSkipped } from "./gear-score";
import ItemView from "./ItemView.vue";
import { marketName } from "../market/exchange";
import MarketView from "../market/MarketView.vue";
import { prices } from "../market/prices";
import { profileRules, saveProfileRules } from "../options/profiles";
import { saveSettings, type Settings } from "../options/settings";
import HelpPage from "../shell/HelpPage.vue";

const props = defineProps<{
  settings: Settings;
  /** The item's text, as the game copied it. "" for none yet. */
  text: string;
  /** Why the last copy failed. */
  problem?: string;
}>();
const emit = defineEmits<{ saved: [settings: Settings]; options: []; help: [] }>();

const typed = ref("");
const shown = ref("");
watch(() => props.text, (text) => { shown.value = text; }, { immediate: true });
const item = computed(() => readItem(shown.value));
/** Its name on poe.ninja, for what is sold by the piece (currency, runes…): there is nothing to craft on it. */
const sold = computed(() => item.value && marketName(item.value, modData, prices.snapshot?.values));
const check = computed(() => props.settings.itemCheck);
const levels = computed(() => (item.value && check.value.showScore && !scoreSkipped(item.value, check.value.scoreSkip) ? check.value.levels : undefined));
const trouble = computed(() => props.problem || (shown.value && !item.value ? t("This text is not a Path of Exile 2 item.") : ""));

const saveGear = async (slot: string, text: string | null) => emit("saved", await saveSettings({ myGear: { [slot]: text || null } }));
</script>

<template>
  <header v-if="!item">
    <h1>{{ t("No item yet") }}</h1>
    <p>{{ t("Hover an item in the game and press {key}: it shows over the game, and here.", { key: settings.shortcuts.modCheck.label || t("(no key set)") }) }}</p>
  </header>
  <p v-if="trouble" class="trouble" role="alert">{{ trouble }}</p>
  <MarketView v-if="item && sold" :item="item" :name="sold" :units="settings.prices.units" :league="prices.snapshot?.league ?? 'Standard'" :sellers="false" :options="settings.trade" />
  <ItemView
    v-else-if="item" :item="item" :item-text="shown" currency-bar
    :default-currencies="settings.defaultCurrencies" :multi-currency="settings.currencyMulti" :show-chances="settings.showChances"
    :price-units="settings.prices.enabled ? settings.prices.units : []" :rules="profileRules(settings)" :score-levels="levels"
    :my-gear="settings.myGear" :compare="check.compare" :weapon-sets="check.weaponSets" :active-set="check.activeSet"
    @rules="async (rules) => emit('saved', await saveProfileRules(rules))" @save-gear="saveGear"
  />
  <details>
    <summary>{{ t("What Garimpo does") }}</summary>
    <HelpPage :settings="settings" only="Item" @open-options="emit('options')" />
    <button type="button" @click="emit('help')">{{ t("Help") }}</button>
  </details>
  <details>
    <summary>{{ t("Test without the game: paste item text") }}</summary>
    <textarea v-model="typed" rows="9" :placeholder="t('Paste the text copied with Ctrl+C')" />
    <button type="button" @click="shown = typed">{{ t("Parse") }}</button>
  </details>
  <small>{{ t("Mod data: RePoE PoE2 {version} ({date})", modDataVersion) }}</small>
</template>

<style scoped>
h1 { margin: 0; font-size: 1.3rem; color: #f2b84b; }
p { margin: 0.3rem 0 1rem; color: #9db0b0; }
.trouble { color: #ff8a7a; }
details { margin-top: 1rem; }
details > button { margin-top: 0.6rem; }
summary, small { color: #9db0b0; }
summary { cursor: pointer; }
textarea { box-sizing: border-box; width: 100%; margin: 0.5rem 0; padding: 0.5rem; font: inherit; color: #eaf0ea; background: #0f1b1e; border: 1px solid #46626a; }
button { font: inherit; padding: 0.3rem 1rem; color: #eaf0ea; background: #2b3d42; border: 0; cursor: pointer; }
small { display: block; margin-top: 1rem; }
</style>
