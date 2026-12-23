<script setup lang="ts">
// The overlay's buttons, at its top right whatever it shows and however far it is scrolled. They say how
// much room they take (`--buttons`), for the titles to stop before them.
import { computed, onMounted, onUnmounted, onUpdated, useTemplateRef } from "vue";
import { t } from "../i18n/i18n";
import AppIcon from "../ui/AppIcon.vue";
import type { IconName } from "../ui/icons";

const props = defineProps<{
  /** Each: undefined when there is no use for it, else whether it is on. */
  currencies?: boolean;
  price?: boolean;
  craft?: boolean;
  pinned: boolean;
}>();
type Name = "currencies" | "price" | "craft" | "help" | "options" | "pin" | "close";
const emit = defineEmits<{ press: [name: Name]; room: [pixels: number] }>();

const say = (text: string) => text;
interface Button { name: Name; icon: IconName; label: string; about?: string; on?: boolean }
const buttons = computed<Button[]>(() => [
  ...(props.currencies === undefined ? [] : [{
    name: "currencies" as const, icon: "coins" as const, on: props.currencies,
    label: props.currencies ? say("Hide currencies") : say("Currencies: see what each one can add"),
  }]),
  ...(props.price === undefined ? [] : [props.price
    ? { name: "price" as const, icon: "search" as const, on: true, label: say("Search on the trade site (opens your browser)") }
    : { name: "price" as const, icon: "search" as const, label: say("Price check"), about: say("Price check: tick what to search on the trade site") }]),
  ...(props.craft === undefined ? [] : [props.craft
    ? { name: "craft" as const, icon: "hammer" as const, on: true, label: say("Close Advanced Crafting") }
    : { name: "craft" as const, icon: "hammer" as const, label: say("Advanced Crafting"), about: say("Advanced Crafting: every crafting method, simulated on this item") }]),
  { name: "help", icon: "circle-question-mark", label: say("Help") },
  { name: "options", icon: "settings", label: say("Options") },
  { name: "pin", icon: props.pinned ? "pin-off" : "pin", on: props.pinned, label: props.pinned ? say("Unpin (close automatically again)") : say("Pin: keep this window open") },
  { name: "close", icon: "x", label: say("Close") },
]);

const row = useTemplateRef<HTMLElement>("row");
const GAP = 8;
function measure() {
  const [first] = row.value?.children ?? [];
  if (first && row.value) emit("room", Math.ceil(row.value.getBoundingClientRect().right - first.getBoundingClientRect().left) + GAP);
}
onUpdated(measure);
onMounted(() => { measure(); window.addEventListener("resize", measure); });
onUnmounted(() => window.removeEventListener("resize", measure));
</script>

<template>
  <div ref="row" class="buttons">
    <button
      v-for="{ name, icon, label, about, on } in buttons" :key="name" type="button" :class="[name, { on }]"
      :title="t(about ?? label)" :aria-label="t(label)" @click="emit('press', name)"
    ><AppIcon :name="icon" /></button>
  </div>
</template>

<style scoped>
/* No height of its own: what is under it starts at the same place. Above the edges that resize the window. */
.buttons { position: sticky; top: -0.15rem; z-index: 11; display: flex; justify-content: flex-end; gap: 0.3rem; height: 0; margin: -0.15rem -0.3rem 0 0; }
button {
  flex: none; display: grid; place-items: center; padding: 0; border: 1px solid #365057; border-radius: 4px; background: #17262a; color: #7a8f92; cursor: pointer;
  /* Smaller only in an overlay narrower than usual, for the title's sake. */
  --side: clamp(20px, 5.4vw, 28px); width: var(--side); height: var(--side);
}
button :deep(svg) { width: 18px; height: 18px; }
button:hover { border-color: #6d8e97; color: #c0cdca; }
.on { border-color: #6fd08c; background: #15352a; color: #6fd08c; }
.price.on { border-color: #f2b84b; background: #2e2a18; color: #f2b84b; }
/* As the main window's. The theme has a rule of its own for every button. */
.buttons .close:hover { border-color: #b3302a; background: #b3302a; color: #fff; }
</style>
