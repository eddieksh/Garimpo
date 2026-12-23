<script setup lang="ts">
// A note on the screen, in a window of its own (src-tauri/src/notes/mod.rs). The mouse only gets
// here while Garimpo's window is in use.
import { invoke } from "@tauri-apps/api/core";
import { onMounted, onUnmounted, ref } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import { PRIORITY_SIGNS, type NoteDetails } from "./note";
import { EDGES, Hold, type Edge } from "./note-pointer";

const note = ref<{ text: string; details: NoteDetails; unlocked: boolean }>();

/** Asked over and over: this window isn't let near the settings, which tell the others of a change. */
const EVERY = 100;
let next = 0;
let open = true;
async function read() {
  const now = await invoke<NonNullable<typeof note.value>>("read_note").catch(() => undefined);
  if (!open) return;
  note.value = now;
  next = window.setTimeout(read, EVERY);
}
onMounted(() => {
  document.documentElement.style.background = "transparent";
  void read();
});
onUnmounted(() => {
  open = false;
  clearTimeout(next);
});

// ---- Under the mouse

let held: { hold: Hold; edge?: Edge } | undefined;
/** What was last held was moved: the click that ends it isn't half of a double one. */
let moved = false;
let frame = 0;

function take(event: PointerEvent, edge?: Edge) {
  if (!note.value?.unlocked || event.button !== 0) return;
  const scale = window.devicePixelRatio || 1;
  const { x, y } = note.value.details.appearance;
  held = { hold: new Hold(event, { x, y, width: Math.round(innerWidth * scale), height: Math.round(innerHeight * scale) }, scale, edge), edge };
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function send(event: PointerEvent, done: boolean) {
  const place = held?.hold.to(event);
  if (place) void invoke("place_note", { x: place.x, y: place.y, size: held!.edge ? [place.width, place.height] : null, done }).catch(() => {});
}
/** Once a frame is as often as it can be seen. */
function drag(event: PointerEvent) {
  if (!held) return;
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => send(event, false));
}
function release(event: PointerEvent) {
  if (!held) return;
  cancelAnimationFrame(frame);
  send(event, true);
  moved = held.hold.moved;
  held = undefined;
}

const hide = () => void invoke("hide_note").catch(() => {});
const openInNotepad = () => { if (!moved) void invoke("edit_note").catch(() => {}); };
</script>

<template>
  <section
    v-if="note" :class="{ unlocked: note.unlocked }"
    :style="{ font: `${note.details.appearance.size}px ${note.details.appearance.font}`, color: note.details.appearance.color, background: `rgb(10 20 22 / ${note.details.appearance.background})` }"
    @pointerdown="take($event)" @pointermove="drag" @pointerup="release" @pointercancel="release" @dblclick="openInNotepad"
  >
    <!-- Its room is kept when locked, or the text would jump. -->
    <p class="hint" :aria-hidden="!note.unlocked">{{ t("Drag to move · Edit in Notepad") }}</p>
    <template v-if="note.unlocked">
      <i v-for="edge in EDGES" :key="edge" :class="['edge', edge]" :title="edge === 'se' ? t('Drag the edges or this corner to resize') : undefined" @pointerdown.stop="take($event, edge)" @dblclick.stop />
      <button
        type="button" :title="t('Hide from screen (stays in Notepad)')" :aria-label="t('Hide from screen (stays in Notepad)')"
        @pointerdown.stop @dblclick.stop @click="hide"
      ><AppIcon name="x" /></button>
    </template>
    <h1 v-if="note.details.showTitle && note.details.title.trim()">{{ note.details.title.trim() }}</h1>
    <div v-if="note.details.mode === 'text'" class="text">{{ note.text }}</div>
    <ul v-else>
      <li v-for="(line, place) in note.details.lines" :key="place">
        <span>{{ note.details.mode === "bullets" ? "•" : line.checked ? "☑" : "☐" }}</span>
        <span v-if="PRIORITY_SIGNS[line.priority]" :class="line.priority">{{ PRIORITY_SIGNS[line.priority] }}</span>
        <span :class="{ done: note.details.mode === 'tasks' && line.checked }">{{ line.text }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
section { position: relative; box-sizing: border-box; min-height: 100vh; padding: 0.6rem 0.75rem; overflow-wrap: anywhere; user-select: none; pointer-events: none; }
/* Drawn over it: a border would take room. */
.unlocked { pointer-events: auto; cursor: move; box-shadow: inset 0 0 0 1px #2fd6a6; }
.hint { margin: 0 1.7rem 0.4rem 0; font: 12px sans-serif; color: #2fd6a6; visibility: hidden; }
.unlocked .hint { visibility: visible; }
h1 { margin: 0 0 0.35em; padding-bottom: 0.2em; font-size: 1.1em; font-weight: 700; border-bottom: 1px solid; }
.text { white-space: pre-wrap; }
ul { margin: 0; padding: 0; list-style: none; }
li { display: flex; align-items: baseline; gap: 0.4em; white-space: pre-wrap; }
.done { text-decoration: line-through; opacity: 0.7; }
.high { color: #ff7a6b; }
.low { opacity: 0.6; }
button { position: absolute; top: 5px; right: 5px; z-index: 2; display: grid; place-items: center; width: 22px; height: 22px; padding: 0; font-size: 14px; color: #eaf0ea; background: #17262a; border: 1px solid #46626a; border-radius: 4px; cursor: pointer; }
button:hover { color: #ff8a7e; border-color: #ff8a7e; }
.edge { position: fixed; z-index: 1; }
.n, .s { left: 0; right: 0; height: 6px; cursor: ns-resize; }
.e, .w { top: 0; bottom: 0; width: 6px; cursor: ew-resize; }
.n, .ne, .nw { top: 0; }
.s, .se, .sw { bottom: 0; }
.e, .ne, .se { right: 0; }
.w, .nw, .sw { left: 0; }
.ne, .nw, .se, .sw { width: 13px; height: 13px; }
.ne, .sw { cursor: nesw-resize; }
.nw, .se { cursor: nwse-resize; }
.se { background: linear-gradient(135deg, transparent 50%, #2fd6a6 50%); }
</style>
