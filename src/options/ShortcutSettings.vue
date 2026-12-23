<script setup lang="ts">
// The key of each shortcut: click one, then press the new key. `chat`: those of the chat commands, in their own section.
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import { DEFAULT_SHORTCUTS, NO_BINDING, NO_SHORTCUTS, bindingFromKey, bindingFromMouse, type Binding, type KeyboardLayout } from "./keys";
import { getSettings, saveSettings, type Settings } from "./settings";
import { CHAT_SHORTCUTS, SHORTCUTS, SLOTS, keyOf, takenBy, warnings, type Shortcut, type Slot } from "./shortcut-list";

const props = defineProps<{ section?: "chat" }>();
const groups = computed(() => (props.section ? CHAT_SHORTCUTS : SHORTCUTS));
const settings = ref<Settings>();
/** The one that waits for its key. */
const waiting = ref<{ shortcut: Shortcut; slot: Slot }>();
const said = ref("");

const waits = (shortcut: Shortcut, slot: Slot) => waiting.value?.slot === slot && waiting.value.shortcut.id === shortcut.id;
function choose(shortcut: Shortcut, slot: Slot) {
  const cancel = waits(shortcut, slot);
  waiting.value = cancel ? undefined : { shortcut, slot };
  said.value = cancel ? "" : t("Press a key or mouse button… (click the key again to cancel)");
}

async function setKey(shortcut: Shortcut, slot: Slot, key: Binding) {
  if (!settings.value) return;
  const name = t(shortcut.name);
  const other = takenBy(settings.value, slot, shortcut, key);
  if (other) {
    said.value = t('"{key}" is already used by "{name}".', { key: key.label, name: t(other.name) });
    return;
  }
  settings.value = await saveSettings({ [slot]: { [shortcut.id]: key } });
  waiting.value = undefined;
  said.value = key.code ? t("Saved: {name} = {key}", { name, key: key.label }) : t("{name}: no shortcut.", { name });
}
async function reset(changes: Parameters<typeof saveSettings>[0], done: string) {
  settings.value = await saveSettings(changes);
  said.value = done;
}
const resetKeys = () => reset({ shortcuts: DEFAULT_SHORTCUTS, altShortcuts: NO_SHORTCUTS }, t("Shortcuts reset to defaults."));
const resetOverlay = () => reset({ overlay: { scale: 1, position: null } }, t("Overlay size and position reset."));

/** To name the keys that type an accent. */
let layout: KeyboardLayout | undefined;
const listeners: Partial<{ [Name in keyof WindowEventMap]: (event: WindowEventMap[Name]) => void }> = {
  keydown(event) {
    if (!waiting.value) return;
    event.preventDefault();
    const { shortcut, slot } = waiting.value;
    const key = bindingFromKey(event, !!shortcut.hold, layout);
    if (key) void setKey(shortcut, slot, key);
  },
  mousedown(event) {
    // A click on a button is for the page: the one that waits, to cancel.
    if (!waiting.value || (event.target as HTMLElement).closest("button")) return;
    event.preventDefault();
    const { shortcut, slot } = waiting.value;
    const button = bindingFromMouse(event, !!shortcut.hold);
    if (button) void setKey(shortcut, slot, button);
    else said.value = t("Plain left/right clicks need a modifier (Ctrl, Alt or Shift).");
  },
  /** The page would go back or forward. */
  mouseup(event) {
    if (event.button > 2) event.preventDefault();
  },
};
const names = Object.keys(listeners) as (keyof typeof listeners)[];
let stop: UnlistenFn | undefined;
onMounted(async () => {
  for (const name of names) window.addEventListener(name, listeners[name] as EventListener, true);
  const { keyboard } = navigator as { keyboard?: { getLayoutMap?(): Promise<KeyboardLayout> } };
  keyboard?.getLayoutMap?.().then((map) => { layout = map; }, () => {});
  stop = await listen<Settings>("settings-changed", ({ payload }) => { settings.value = payload; });
  settings.value = await getSettings();
});
onUnmounted(() => {
  for (const name of names) window.removeEventListener(name, listeners[name] as EventListener, true);
  stop?.();
});
</script>

<template>
  <section v-if="settings" class="shortcuts">
    <template v-if="!props.section">
      <h2>{{ t("Shortcuts") }}</h2>
      <p class="quiet">{{ t("Tip: use keys that no other overlay or tool already uses (Exiled Exchange, Path of Building…). Two programs listening to the same key can get in each other's way.") }}</p>
    </template>
    <div v-for="group in groups" :key="group.title" class="group">
      <h3 v-if="group.title">{{ t(group.title) }}</h3>
      <div v-for="shortcut in group.shortcuts" :key="shortcut.id" class="shortcut">
        <div class="what">
          <strong>{{ t(shortcut.name) }}</strong>
          <p class="quiet">{{ t(shortcut.help) }}</p>
          <p v-for="warning in warnings(settings, shortcut)" :key="warning" class="warning">⚠ {{ warning }}</p>
        </div>
        <div class="keys">
          <div v-for="slot in SLOTS" :key="slot" class="slot">
            <small>{{ slot === "shortcuts" ? t("Main") : t("Alternate") }}</small>
            <button
              class="key" :class="{ waits: waits(shortcut, slot), none: !keyOf(settings, slot, shortcut.id).code }"
              :title="waits(shortcut, slot) ? t('Click to cancel') : t('Click, then press the new key or mouse button')" @click="choose(shortcut, slot)"
            >{{ waits(shortcut, slot) ? t("Press a key…") : keyOf(settings, slot, shortcut.id).code ? keyOf(settings, slot, shortcut.id).label : t("None") }}</button>
            <button
              v-if="keyOf(settings, slot, shortcut.id).code && !waits(shortcut, slot) && (shortcut.optional || slot === 'altShortcuts')"
              class="remove" :title="t('Clear')" :aria-label="t('Clear')" @click="setKey(shortcut, slot, NO_BINDING)"
            ><AppIcon name="x" /></button>
          </div>
        </div>
      </div>
    </div>
    <p v-if="said" class="said" role="status">{{ said }}</p>
    <div v-if="!props.section" class="resets">
      <button @click="resetKeys">{{ t("Reset shortcuts") }}</button>
      <button @click="resetOverlay">{{ t("Reset overlay size and position") }}</button>
    </div>
  </section>
</template>

<style scoped>
h2 { margin: 0.4rem 0; font-size: 1.1rem; color: #f2b84b; }
h3 { margin: 0 0 0.2rem; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.04em; color: #2fd6a6; }
p { margin: 0; }
button { padding: 0.25rem 0.8rem; background: #2b3d42; border: 1px solid #46626a; color: #eaf0ea; cursor: pointer; }
button:hover { border-color: #6d8e97; }
.quiet { font-size: 0.85em; color: #84989a; }
.warning { margin-top: 0.2rem; font-size: 0.85em; color: #e0a84a; }
.group { margin-top: 0.8rem; padding: 0.6rem 0.8rem; background: #0f1b1e; border: 1px solid #203236; border-radius: 6px; }
.shortcut { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; padding: 0.5rem 0; }
.shortcut + .shortcut { border-top: 1px solid #203236; }
.what { flex: 1 1 16rem; }
.what strong { font-weight: 500; color: #eaf0ea; }
.keys { display: grid; gap: 0.3rem; align-content: center; }
.slot { display: grid; grid-template-columns: 4.5rem 8rem 1.7rem; gap: 0.3rem; align-items: center; }
.slot small { color: #6d8e97; }
.key { padding: 0.2rem 0.5rem; background: #17262a; border-radius: 4px; white-space: nowrap; }
.key.none { color: #6d8e97; }
.key.waits { border-color: #2fd6a6; color: #2fd6a6; }
.remove { padding: 0.1rem 0.35rem; background: none; border-color: transparent; color: #84989a; }
.said { margin-top: 0.6rem; font-size: 0.9em; color: #9db0b0; }
.resets { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.6rem; }
</style>
