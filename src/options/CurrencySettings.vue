<script setup lang="ts">
// The currencies already ticked over an item: one, or several where the bar takes several.
import { watch } from "vue";
import { AVAILABLE_CURRENCIES, BASIC_CURRENCIES, type CurrencyId } from "../craft/currencies";
import { t } from "../i18n/i18n";
import "./form.css";
import OneOf from "./OneOf.vue";
import { useSettings } from "./use-settings";

const say = (text: string) => text;
const MOST_USED: CurrencyId = "exalted";
const TAKES = [{ is: false, text: say("One currency at a time: clicking one unticks the other") }, { is: true, text: say("Several at once: their lists are combined") }];
const ABOUT = {
  one: say("Ticked in the overlay's currency bar when an item is shown, if it can be used on it: one at most, as the bar takes one at a time."),
  several: say("Ticked in the overlay's currency bar when an item is shown, if they can be used on it."),
};

const { settings, error, save } = useSettings();
const oneOf = (ids: CurrencyId[]) => (ids.includes(MOST_USED) ? [MOST_USED] : ids.slice(0, 1));
// A new install has several, and a bar that takes one.
watch(settings, (now) => {
  if (now && !now.currencyMulti && now.defaultCurrencies.length > 1) save({ defaultCurrencies: oneOf(now.defaultCurrencies) });
});
function toggle(id: CurrencyId) {
  const { currencyMulti, defaultCurrencies: ids } = settings.value!;
  const others = ids.filter((one) => one !== id);
  save({ defaultCurrencies: others.length < ids.length ? others : currencyMulti ? [...ids, id] : [id] });
}
</script>

<template>
  <section v-if="settings" class="form">
    <h2>{{ t("Currency bar") }}</h2>
    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>
    <OneOf :title="t('Ticked at a time')" :answers="TAKES" :chosen="settings.currencyMulti" @choose="(currencyMulti) => save({ currencyMulti })" />
    <h3>{{ t("Default currencies") }}</h3>
    <p>{{ t(settings.currencyMulti ? ABOUT.several : ABOUT.one) }}</p>
    <div class="currencies">
      <button v-for="{ id, name, effect, icon } in AVAILABLE_CURRENCIES" :key="id" type="button" class="currency" :aria-pressed="settings.defaultCurrencies.includes(id)" :title="`${name}\n${t(effect)}`" @click="toggle(id)">
        <img :src="icon" alt="" />{{ t(name) }}
      </button>
    </div>
    <div class="line">
      <button v-if="settings.currencyMulti" type="button" class="usual" @click="save({ defaultCurrencies: [...BASIC_CURRENCIES] })">{{ t("Reset to basic currencies") }}</button>
      <button v-else type="button" class="none" :disabled="!settings.defaultCurrencies.length" @click="save({ defaultCurrencies: [] })">{{ t("None by default") }}</button>
    </div>
  </section>
</template>

<style scoped>
.currencies { display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: 0.4rem; }
.form .currency { display: flex; align-items: center; gap: 0.6rem; padding: 0.25rem 0.6rem; border-color: #2b3d42; background: #17262a; color: #9db0b0; text-align: left; }
.form .currency[aria-pressed="true"] { border-color: #6fd08c; background: #15352a; color: #eaf0ea; }
img { width: 1.8rem; height: 1.8rem; object-fit: contain; opacity: 0.6; }
[aria-pressed="true"] img { opacity: 1; }
</style>
