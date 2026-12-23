<script setup lang="ts">
// The user's Currency tabs, by name: the game doesn't say which one is open, so they do.
import { nextTick, ref } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import { textIn } from "../ui/field";

const props = defineProps<{
  tabs: { id: string; name: string }[];
  chosen?: string;
  disabled: boolean;
  /** Returns whether it was. */
  add: (name: string) => boolean;
}>();
const emit = defineEmits<{ choose: [id: string]; remove: [id: string] }>();

/** Of the new one, while it is written. */
const name = ref<string>();
const field = ref<HTMLInputElement>();
async function start() {
  name.value = "";
  await nextTick();
  field.value?.focus?.();
}
function finish() {
  if (name.value?.trim() && props.add(name.value)) name.value = undefined;
}
</script>

<template>
  <fieldset :disabled="disabled">
    <legend class="dim">{{ tabs.length > 1 ? t("Currency tab open in the game") : t("Currency tab") }}</legend>
    <span v-for="tab in tabs" :key="tab.id" class="tab" :class="{ chosen: tabs.length > 1 && tab.id === chosen }">
      <label><input v-if="tabs.length > 1" type="radio" name="wealth-tab" :checked="tab.id === chosen" @change="emit('choose', tab.id)" />{{ tab.name }}</label>
      <button type="button" class="remove" :title="t('Remove {name}', { name: tab.name })" :aria-label="t('Remove {name}', { name: tab.name })" @click="emit('remove', tab.id)"><AppIcon name="x" /></button>
    </span>
    <form v-if="name !== undefined || !tabs.length" @submit.prevent="finish">
      <input ref="field" class="name" maxlength="40" :value="name" :placeholder="t('Tab name')" :aria-label="t('Tab name')" @input="name = textIn($event)" />
      <button type="button" class="add" :disabled="!name?.trim()" @click="finish">{{ t("Add tab") }}</button>
      <button v-if="tabs.length" type="button" @click="name = undefined">{{ t("Cancel") }}</button>
    </form>
    <button v-else type="button" class="start" @click="start">{{ t("Add tab") }}</button>
  </fieldset>
</template>

<style scoped>
fieldset, form { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; min-width: 0; }
fieldset { margin: 0 0 0.6rem; padding: 0; border: 0; }
legend { margin-bottom: 0.3rem; padding: 0; }
.tab { display: inline-flex; max-width: 100%; border: 1px solid #2b3d42; border-radius: 5px; background: #17262a; }
.chosen { border-color: #6fd08c; }
label { display: flex; align-items: center; gap: 0.4rem; min-width: 0; padding: 0.3rem 0.2rem 0.3rem 0.6rem; overflow-wrap: anywhere; }
[type="radio"] { margin: 0; accent-color: #6fd08c; }
.tab .remove { display: flex; align-items: center; padding: 0 0.5rem; border: 0; background: none; color: #9db0b0; font-size: 0.8em; }
.remove:hover:not(:disabled) { color: #ff8a7e; }
.name { box-sizing: border-box; width: 11rem; max-width: 100%; padding: 0.3rem 0.5rem; border: 1px solid #46626a; border-radius: 5px; background: #0f1b1e; color: #eaf0ea; font: inherit; }
</style>
