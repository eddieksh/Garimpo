<script setup lang="ts">
// Tooltips in Garimpo's look for anything with a `title`, in any window. The browser's own are cut
// short and slow to come, so while the mouse is over an element its title, and those of what it is in,
// are taken off the page, then put back.
//
// Lines may start with a mark of tooltip.ts. A tooltip higher than the window asks for a higher window
// ("tooltip-space", heard by the overlay); when that isn't enough it is set in columns, then smaller.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { TOOLTIP_DIM, TOOLTIP_HIGHLIGHT } from "./tooltip";

const WAIT = 350;
const EDGE = 8;
const text = ref("");
const style = ref<Record<string, string>>({});
const box = useTemplateRef<HTMLElement>("box");
const lines = computed(() => text.value.split("\n").map((line) => {
  const mark = line.startsWith(TOOLTIP_HIGHLIGHT) ? "mine" : line.startsWith(TOOLTIP_DIM) ? "dim" : "";
  return { mark, text: mark ? line.slice(1) : line || "\u00a0" };
}));

/** Titles off the page: each element with its own, the one under the mouse first. */
let taken = new Map<HTMLElement, string>();
let timer = 0;
let mouseX = 0;
let asked = false;

const askForHeight = (height: number) => window.dispatchEvent(new CustomEvent("tooltip-space", { detail: { height } }));

function take(from: Element | null) {
  for (let el = from?.closest<HTMLElement>("[title]") ?? null; el; el = el.parentElement?.closest<HTMLElement>("[title]") ?? null) {
    taken.set(el, el.title);
    el.removeAttribute("title");
  }
}
function close() {
  clearTimeout(timer);
  text.value = "";
  if (asked) askForHeight(0);
  asked = false;
}
function putBack() {
  close();
  // Not over a title Vue wrote meanwhile.
  for (const [el, title] of taken) if (!el.hasAttribute("title")) el.title = title;
  taken = new Map();
}

function enter(target: EventTarget | null) {
  const under = target instanceof Element ? target : null;
  const [current] = taken.keys();
  // Still in the same one, and in none closer.
  if (current?.contains(under) && !under?.closest("[title]")) return;
  putBack();
  take(under);
  const [first] = taken.keys();
  if (first) timer = window.setTimeout(() => open(first), WAIT);
}

async function open(el: HTMLElement) {
  const titles = [...taken.values()].filter((title) => title.trim());
  if (!titles.length) return;
  // A word explained inside a modifier (GameTerms.vue): the modifier's own tooltip follows.
  text.value = el.tagName === "DFN" ? titles.join("\n\n") : (taken.get(el) ?? "");
  if (!text.value.trim()) return close();
  // As large as the text around, which the user may have enlarged.
  const size = parseFloat(getComputedStyle(el.closest(".layout, .panel, main") ?? document.body).fontSize) * 0.85;
  const measure = async (more: Record<string, string>) => {
    style.value = { visibility: "hidden", left: "0", top: "0", fontSize: `${size}px`, ...more };
    await nextTick();
    return box.value?.offsetHeight ?? 0;
  };
  let height = await measure({});
  if (height + 2 * EDGE > innerHeight) {
    asked = true;
    askForHeight(height + 2 * EDGE);
    await new Promise((done) => setTimeout(done, 120));
  }
  const at = el.getBoundingClientRect();
  const under = innerHeight - at.bottom - 4 - EDGE;
  const over = at.top - 4 - EDGE;
  const room = Math.max(under, over);
  for (const [columns, scale] of [[2, 1], [3, 1], [3, 0.85], [4, 0.7]] as const) {
    if (height <= room) break;
    height = await measure({ columnCount: String(columns), maxWidth: `${innerWidth - 2 * EDGE}px`, fontSize: `${size * scale}px` });
  }
  // The mouse may have left while the window grew.
  if (!taken.has(el) || !box.value) return;
  const top = height <= under || under >= over ? at.bottom + 4 : at.top - 4 - height;
  const within = (value: number, length: number, all: number) => `${Math.max(EDGE, Math.min(value, all - length - EDGE))}px`;
  style.value = { ...style.value, visibility: "visible", left: within(mouseX + 14, box.value.offsetWidth, innerWidth), top: within(top, height, innerHeight) };
}

const listeners: [keyof DocumentEventMap, (event: never) => void][] = [
  ["mouseover", (event: MouseEvent) => enter(event.target)],
  ["mousemove", (event: MouseEvent) => { mouseX = event.clientX; }],
  // With the keyboard only: a click also gives the focus, and closes.
  ["focusin", ({ target }: FocusEvent) => { if ((target as Element).matches(":focus-visible")) { mouseX = (target as Element).getBoundingClientRect().left; enter(target); } }],
  ["focusout", () => putBack()],
  ["mousedown", () => close()],
  ["keydown", (event: KeyboardEvent) => { if (event.key === "Escape") close(); }],
  ["mouseleave", () => putBack()],
];
onMounted(() => {
  for (const [name, heard] of listeners) document.addEventListener(name, heard as EventListener, { passive: true });
  window.addEventListener("blur", putBack);
});
onBeforeUnmount(() => {
  putBack();
  for (const [name, heard] of listeners) document.removeEventListener(name, heard as EventListener);
  window.removeEventListener("blur", putBack);
});
</script>

<template>
  <div v-if="text" ref="box" class="tip" role="tooltip" :style="style">
    <p v-for="(line, i) in lines" :key="i" :class="line.mark">{{ line.text }}</p>
  </div>
</template>

<style scoped>
.tip {
  position: fixed; z-index: 1000; box-sizing: border-box; max-width: min(44em, calc(100vw - 16px)); padding: 0.5em 0.75em;
  color: #eaf0ea; background: #0c1719; border: 1px solid #46626a; border-top-color: #f2b84b; box-shadow: 0 6px 18px #000a;
  line-height: 1.4; white-space: pre-wrap; font-variant-numeric: tabular-nums; pointer-events: none; column-gap: 1.6em;
}
p { margin: 0; break-inside: avoid; }
.mine { color: #f2b84b; font-weight: 600; }
.dim { color: #7a8f92; }
</style>
