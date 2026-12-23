<script setup lang="ts">
// The lines of a note that is a list, one box each. Enter makes the next one.
import { useTemplateRef, watch } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import { PRIORITY_SIGNS, newLine, type NoteLine, type Priority } from "./note";

const props = defineProps<{ lines: NoteLine[]; tasks: boolean }>();
const emit = defineEmits<{ change: [make: (lines: NoteLine[]) => NoteLine[]] }>();
const say = (text: string) => text;
const PRIORITIES: [Priority, string][] = [["none", say("None")], ["low", say("Low")], ["normal", say("Normal")], ["high", say("High")]];

const list = useTemplateRef<HTMLElement>("list");
const set = (place: number, change: Partial<NoteLine>) => emit("change", (lines) => lines.map((line, its) => (its === place ? { ...line, ...change } : line)));

/** The box to go to once it is there: a line is saved before it is shown. */
let wanted: number | undefined;
function add(place: number) {
  wanted = place;
  emit("change", (lines) => [...lines.slice(0, place), newLine(), ...lines.slice(place)]);
}
watch(() => props.lines.length, () => {
  if (wanted !== undefined) list.value?.querySelectorAll<HTMLInputElement>(".words")[wanted]?.focus();
  wanted = undefined;
}, { flush: "post" });
const valueOf = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <div ref="list">
    <div v-for="(line, place) in lines" :key="place" class="line">
      <input v-if="tasks" type="checkbox" :checked="line.checked" :aria-label="t('Completed')" @change="set(place, { checked: !line.checked })" />
      <span v-else>•</span>
      <input class="words" :class="{ done: tasks && line.checked }" :value="line.text" :aria-label="t('List item')" @change="set(place, { text: valueOf($event) })" @keydown.enter.prevent="set(place, { text: valueOf($event) }), add(place + 1)" />
      <select :value="line.priority" :aria-label="t('Priority')" :title="t('Priority')" @change="set(place, { priority: valueOf($event) as Priority })">
        <option v-for="[id, name] in PRIORITIES" :key="id" :value="id">{{ PRIORITY_SIGNS[id] }} {{ t(name) }}</option>
      </select>
      <button type="button" :title="t('Delete')" :aria-label="t('Delete')" @click="emit('change', (all) => all.filter((_, its) => its !== place))"><AppIcon name="x" /></button>
    </div>
    <button type="button" class="add" @click="add(lines.length)"><AppIcon name="plus" /> {{ t("Add item") }}</button>
  </div>
</template>

<style scoped>
.line { display: flex; align-items: center; gap: 0.5rem; padding: 0.15rem 0; }
.words { flex: 1; min-width: 0; }
.words, select { padding: 0.3rem 0.5rem; font: inherit; color: #eaf0ea; background: #0a1416; border: 1px solid #2b3d42; border-radius: 5px; }
.done { text-decoration: line-through; color: #84989a; }
button { padding: 0.2rem 0.5rem; font: inherit; color: #9db0b0; background: none; border: 0; cursor: pointer; }
button:hover { color: #f2b84b; }
.add { color: #2fd6a6; }
</style>
