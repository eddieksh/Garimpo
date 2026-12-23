<script setup lang="ts">
// Whether a note is over the game, and how it looks there.
import { t } from "../i18n/i18n";
import { LIMITS, within, type Note, type NoteAppearance } from "./note";

defineProps<{ note: Note }>();
const emit = defineEmits<{ change: [make: (note: Note) => Partial<Note>] }>();
const say = (text: string) => text;

const look = (change: Partial<NoteAppearance>) => emit("change", ({ appearance }) => ({ appearance: { ...appearance, ...change } }));
const FONTS: [NoteAppearance["font"], string][] = [["sans-serif", say("Sans serif")], ["serif", say("Serif")], ["monospace", say("Monospace")]];
const NUMBERS = [["size", say("Font size")], ["width", say("Width")], ["height", say("Height")]] as const;
const valueOf = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <fieldset>
    <legend>
      <label><input type="checkbox" :checked="note.appearance.pinned" @change="look({ pinned: !note.appearance.pinned })" /> {{ t("Show screen note") }}</label>
    </legend>
    <template v-if="note.appearance.pinned">
      <p>{{ t("It stays over the game and lets the clicks through. With this window in use, drag it to move it, or its edges to resize it.") }}</p>
      <div class="looks">
        <label class="whole"><input type="checkbox" :checked="note.showTitle" @change="emit('change', () => ({ showTitle: !note.showTitle }))" /> {{ t("Show title on screen note") }}</label>
        <label>{{ t("Background opacity") }} <input type="range" min="0" max="1" step="0.05" :value="note.appearance.background" @change="look({ background: Number(valueOf($event)) })" /></label>
        <label>{{ t("Text color") }} <input type="color" :value="note.appearance.color" @change="look({ color: valueOf($event) })" /></label>
        <label>{{ t("Font") }}
          <select :value="note.appearance.font" @change="look({ font: valueOf($event) as NoteAppearance['font'] })"><option v-for="[id, name] in FONTS" :key="id" :value="id">{{ t(name) }}</option></select>
        </label>
        <label v-for="[id, name] in NUMBERS" :key="id">{{ t(name) }}
          <input type="number" :min="LIMITS[id][0]" :max="LIMITS[id][1]" :value="note.appearance[id]" @change="look({ [id]: within(id, ($event.target as HTMLInputElement).valueAsNumber) })" />
        </label>
      </div>
    </template>
  </fieldset>
</template>

<style scoped>
fieldset { margin: 0; padding: 0.2rem 0.9rem 0.5rem; border: 1px solid #203236; border-radius: 6px; }
legend { padding: 0 0.4rem; }
legend label { cursor: pointer; }
p { margin: 0.2rem 0 0.6rem; font-size: 0.85em; color: #84989a; }
.looks { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.5rem 1.4rem; color: #c0cdca; }
.looks label { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; }
.looks .whole { grid-column: 1 / -1; justify-content: flex-start; }
select, [type="number"] { width: 6.5rem; padding: 0.2rem 0.4rem; font: inherit; color: #eaf0ea; background: #0a1416; border: 1px solid #2b3d42; border-radius: 5px; box-sizing: border-box; }
[type="range"] { width: 6.5rem; }
[type="color"] { width: 2.4rem; height: 1.6rem; padding: 0; background: none; border: 0; }
</style>
