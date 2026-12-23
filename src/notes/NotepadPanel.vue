<script setup lang="ts">
// The notepad: the notes on one side, the one that is open on the other. Everything is saved as it is typed.
import { openUrl } from "@tauri-apps/plugin-opener";
import { computed, nextTick, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { t } from "../i18n/i18n";
import type { Settings } from "../options/settings";
import AppIcon from "../ui/AppIcon.vue";
import ConfirmStrip from "../ui/ConfirmStrip.vue";
import NoteLines from "./NoteLines.vue";
import NoteOnScreen from "./NoteOnScreen.vue";
import { LONGEST_TITLE, asText, cleanTitle, inMode, isEmpty, newNote, type Note, type NoteMode } from "./note";
import { useNotes } from "./use-notes";

/** `focusNote`: one double-clicked on the screen, to open. */
const props = defineProps<{ settings: Settings; focusNote?: { index: number; seq: number } }>();
const emit = defineEmits<{ saved: [settings: Settings] }>();
const say = (text: string) => text;

const { notes, add, remove, edit } = useNotes(() => props.settings, (settings) => emit("saved", settings));
const place = ref(0);
const open = computed<Note | undefined>(() => notes.value[place.value]);
const status = ref("");
const page = useTemplateRef<HTMLElement>("page");

async function tell(saving: Promise<boolean>) {
  const done = await saving;
  status.value = done ? "" : say("Could not save the text. Your changes are still here.");
  return done;
}
const change = (make: (note: Note) => Note) => tell(edit(place.value, make));

// ---- The text is saved when the typing rests, or goes elsewhere

const REST = 500;
const typed = ref<string>();
let rest = 0;
function type(text: string) {
  typed.value = text;
  clearTimeout(rest);
  rest = window.setTimeout(keep, REST);
}
async function keep() {
  clearTimeout(rest);
  const text = typed.value;
  // What could not be saved stays in the box, and is tried again with the next key.
  if (text !== undefined && (await change((note) => ({ ...note, text }))) && typed.value === text) typed.value = undefined;
}
onUnmounted(() => void keep());

// ---- Which one is open

async function show(which: number) {
  await keep();
  deleting.value = false;
  typed.value = undefined;
  place.value = which;
  await nextTick();
  const box = (which: string) => page.value?.querySelector<HTMLElement>(`.sheet ${which}`);
  (box("textarea") ?? box(".words") ?? box(".title"))?.focus();
}
async function create() {
  await keep();
  if (await tell(add(newNote()))) await show(notes.value.length - 1);
}
watch(() => props.focusNote?.seq, () => {
  const which = props.focusNote?.index;
  if (which !== undefined && which < notes.value.length) void show(which);
}, { immediate: true });

const deleting = ref(false);
async function drop() {
  deleting.value = false;
  clearTimeout(rest);
  typed.value = undefined;
  if (await tell(remove(place.value))) place.value = Math.max(0, Math.min(place.value, notes.value.length - 1));
}

// ---- The list

const nameOf = (note: Note, its: number) => note.title.trim() || t("Note {n}", { n: its + 1 });
const start = (note: Note) => asText(note).split("\n").find((line) => line.trim()) ?? t("Empty");

async function copy(note: Note) {
  await keep();
  status.value = await navigator.clipboard.writeText(asText(note)).then(() => say("Copied to clipboard."), () => say("Could not copy. Try again."));
}
const POE_RE = "poe.re";
const openPoeRe = () => openUrl(`https://${POE_RE}`).catch(() => { status.value = say("Could not open the browser."); });

const MODES: { id: NoteMode; name: string }[] = [{ id: "text", name: say("Plain text") }, { id: "bullets", name: say("Bullet list") }, { id: "tasks", name: say("Task list") }];
const valueOf = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<template>
  <section ref="page" class="notepad" :aria-label="t('Notepad')">
    <h1>{{ t("Notepad") }}</h1>
    <p class="intro">
      {{ t("Save and copy your regex rules from sites like") }} <a href="#" @click.prevent="openPoeRe">{{ POE_RE }} <AppIcon name="external-link" /></a>.
      {{ t("Any text is welcome. Stored only on this device.") }}
    </p>
    <p role="status" :class="{ status }">{{ t(status) }}</p>
    <div class="desk">
      <div class="list">
        <button type="button" class="new" @click="create"><AppIcon name="plus" /> {{ t("New note") }}</button>
        <p v-if="!notes.length" class="none">{{ t("No saved texts yet.") }}</p>
        <div v-for="(note, its) in notes" :key="its" class="card" :class="{ open: its === place }">
          <button type="button" class="name" :aria-current="its === place ? 'true' : undefined" @click="show(its)">
            <strong :class="{ unnamed: !note.title.trim() }">{{ nameOf(note, its) }}</strong>
            <span>{{ start(note) }}</span>
          </button>
          <span v-if="note.appearance.pinned" class="seen">{{ t("On screen") }}</span>
          <button type="button" class="copy" :title="t('Copy')" :aria-label="`${t('Copy')}: ${nameOf(note, its)}`" @click="copy(note)"><AppIcon name="copy" /></button>
        </div>
      </div>

      <div v-if="open" :key="place" class="sheet">
        <input class="title" :value="open.title" :maxlength="LONGEST_TITLE" :aria-label="t('Title')" :placeholder="t('Note {n}', { n: place + 1 })" @change="change((note) => ({ ...note, title: cleanTitle(valueOf($event)) }))" />
        <div class="modes" role="radiogroup" :aria-label="t('Note format')">
          <button v-for="{ id, name } in MODES" :key="id" type="button" role="radio" :aria-checked="open.mode === id" @click="keep().then(() => change((note) => inMode(note, id)))">{{ t(name) }}</button>
        </div>
        <textarea v-if="open.mode === 'text'" :value="typed ?? open.text" rows="9" spellcheck="false" :aria-label="t('Text')" @input="type(valueOf($event))" @change="keep" />
        <NoteLines v-else class="lines" :lines="open.lines" :tasks="open.mode === 'tasks'" @change="(make) => change((note) => ({ ...note, lines: make(note.lines) }))" />
        <NoteOnScreen :note="open" @change="(make) => change((note) => ({ ...note, ...make(note) }))" />
        <ConfirmStrip v-if="deleting" :question="t('Delete this note?')" :action="t('Delete')" @yes="drop" @no="deleting = false" />
        <button v-else type="button" class="delete" @click="isEmpty(open) && !typed ? drop() : (deleting = true)">{{ t("Delete") }}</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.notepad { color: #eaf0ea; }
h1 { margin: 0; font-size: 1.2rem; color: #f2b84b; }
.intro, .none { margin: 0.4rem 0; color: #9db0b0; }
a { color: #2fd6a6; }
[role="status"] { min-height: 1.4em; margin: 0.2rem 0; color: #f2b84b; }
.desk { display: grid; grid-template-columns: minmax(12rem, 17rem) minmax(0, 1fr); gap: 1.2rem; align-items: start; }
button { font: inherit; color: #eaf0ea; background: none; border: 0; cursor: pointer; }
button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid #f2b84b; outline-offset: -1px; }
.list { display: grid; gap: 0.4rem; }
.new { padding: 0.45rem; color: #2fd6a6; border: 1px dashed #2b6a5a; border-radius: 6px; }
.new:hover { background: #13282a; }
.card { position: relative; display: flex; align-items: center; background: #142124; border-left: 3px solid #2b3d42; border-radius: 0 6px 6px 0; }
.card.open { background: #17302f; border-color: #2fd6a6; }
.name { flex: 1; min-width: 0; padding: 0.4rem 0.6rem; text-align: left; }
.name > * { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.name span { font-size: 0.85em; color: #84989a; }
.unnamed { font-weight: 400; color: #9db0b0; }
.seen { padding: 0 0.4rem; font-size: 0.72em; color: #2fd6a6; border: 1px solid; border-radius: 999px; white-space: nowrap; }
.copy { align-self: stretch; padding: 0 0.7rem; color: #9db0b0; }
.copy:hover { color: #f2b84b; }
.sheet { display: grid; gap: 0.7rem; padding: 0.9rem 1rem; background: #0f1b1e; border: 1px solid #203236; border-radius: 8px; }
.title, textarea { box-sizing: border-box; width: 100%; padding: 0.4rem 0.6rem; font: inherit; color: #eaf0ea; background: #0a1416; border: 1px solid #2b3d42; border-radius: 5px; }
.title { font-weight: 600; }
textarea { resize: vertical; white-space: pre-wrap; overflow-wrap: anywhere; }
.modes { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.modes button { padding: 0.2rem 0.8rem; color: #9db0b0; border: 1px solid #2b3d42; border-radius: 999px; }
.modes [aria-checked="true"] { color: #0c1719; background: #2fd6a6; border-color: #2fd6a6; }
.delete { justify-self: start; padding: 0.2rem 0.8rem; color: #ff8a7e; border: 1px solid #5a2b28; border-radius: 5px; }
.sheet :deep([type="range"]) { accent-color: #2fd6a6; }
.delete:hover { background: #2a1613; }
@media (max-width: 820px) { .desk { grid-template-columns: minmax(0, 1fr); } }
</style>
