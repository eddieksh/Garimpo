<script setup lang="ts">
import { computed, ref } from "vue";
import { language, t } from "../i18n/i18n";
import { textIn } from "../ui/field";
import type { SavedEntry } from "./entry";

const props = defineProps<{
  entry: SavedEntry;
  /** What its materials cost now. */
  cost?: string;
  isShown: boolean;
  /** There is something to put in its place. */
  replaceable: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{ open: []; replace: []; rename: [name: string]; remove: []; layout: [] }>();

const about = computed(() => {
  const { about: { label, steps }, saved } = props.entry;
  const when = saved && new Date(saved).toLocaleString(language.value, { dateStyle: "medium", timeStyle: "short" });
  return [label, when, steps !== undefined && (steps === 1 ? t("1 step") : t("{n} steps", { n: steps })), props.cost].filter(Boolean).join(" · ");
});

/** While it is being written. */
const name = ref<string>();
function write(now?: string) {
  name.value = now;
  emit("layout");
}
function finish() {
  const now = name.value?.trim();
  if (!now) return;
  if (now !== props.entry.name) emit("rename", now);
  write();
}
</script>

<template>
  <li class="entry" :class="{ current: isShown }">
    <form v-if="name !== undefined" @submit.prevent="finish">
      <input class="new-name" type="text" maxlength="120" :value="name" :aria-label="t('New name')" @input="name = textIn($event)" @keydown.esc.stop.prevent="write()" />
      <button type="button" class="rename-ok" :disabled="busy || !name.trim()" @click="finish">{{ t("Rename") }}</button>
      <button type="button" @click="write()">{{ t("Cancel") }}</button>
    </form>
    <template v-else>
      <p><strong>{{ entry.name }}</strong><small>{{ about }}</small></p>
      <span>
        <button type="button" class="open" :disabled="busy" @click="emit('open')">{{ t("Open") }}</button>
        <button v-if="replaceable" type="button" class="replace" :disabled="busy" :title="t('Replace what it holds with what is shown now')" @click="emit('replace')">{{ t("Replace") }}</button>
        <button type="button" class="rename" :disabled="busy" @click="write(entry.name)">{{ t("Rename") }}</button>
        <button type="button" class="delete" :disabled="busy" @click="emit('remove')">{{ t("Delete") }}</button>
      </span>
    </template>
    <slot />
  </li>
</template>

<style scoped>
.entry { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; padding: 0.35rem; border-top: 1px solid #203236; }
.current { border-left: 3px solid #6fd08c; }
p { flex: 1 1 14em; min-width: 0; margin: 0; overflow-wrap: anywhere; }
strong { display: block; color: #ffcf70; font-size: 0.95em; }
small { color: #9db0b0; }
span { display: flex; flex-wrap: wrap; gap: 0.25rem; }
form { display: flex; flex: 1; gap: 0.35rem; }
form input { flex: 1; }
</style>
