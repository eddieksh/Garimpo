/**
 * The keyboard stays with the game, whatever is clicked in the overlay, but for as long as something is
 * typed in one of its boxes.
 */
import { onMounted, onUnmounted } from "vue";
import { invoke } from "@tauri-apps/api/core";

const BOXES = 'textarea, input:not([type="checkbox"], [type="radio"], [type="range"])';
/** The window losing the focus, just after it was given back, isn't the user going to the game. */
const GIVING_BACK = 500;

/** `left`: the user clicked in the game. */
export function useTyping(left: () => void) {
  let typing = false;
  let gaveBack = -Infinity;
  const isBox = (target: EventTarget | null) => target instanceof Element && target.matches(BOXES);
  const take = (on: boolean) => {
    if (typing === on) return;
    typing = on;
    if (!on) gaveBack = performance.now();
    invoke("overlay_keyboard", { on }).catch(() => {});
  };

  const events: [string, (event: Event) => void, boolean?][] = [
    // Before the focus: a window that doesn't take the keyboard gives none.
    ["pointerdown", ({ target }) => { if (target instanceof Element && target.closest(BOXES)) take(true); }, true],
    ["focusin", ({ target }) => { if (isBox(target)) take(true); }],
    ["focusout", (event) => { if (!isBox((event as FocusEvent).relatedTarget)) take(false); }],
    ["blur", () => {
      const wasTyping = typing;
      const givenBack = performance.now() - gaveBack < GIVING_BACK;
      take(false);
      if (wasTyping || !givenBack) left();
    }],
  ];
  onMounted(() => events.forEach(([name, heard, first]) => window.addEventListener(name, heard, first)));
  onUnmounted(() => events.forEach(([name, heard, first]) => window.removeEventListener(name, heard, first)));
}
