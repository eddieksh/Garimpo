// Where the main window is. One place at a time; and, when the overlay opened it (its options or help
// buttons), the way back to the overlay.

import { computed, ref } from "vue";
import { isPlace, type Place } from "./places";

/** What the backend says when the overlay opens this window. `wasVisible`: it was already on screen. */
export interface OpenedFrom { fromOverlay: boolean; wasVisible: boolean }

export function useNavigation(backToOverlay: (hideMain: boolean) => void) {
  const place = ref<Place>("home");
  let before: Place = "home";
  const openedFrom = ref<OpenedFrom | null>(null);

  /** From the menu, a button, a key: the overlay is no longer what one goes back to. */
  function go(to: Place) {
    openedFrom.value = null;
    place.value = to;
  }
  /** From the overlay, or from the tray when `from` says nothing of an overlay. */
  function open(to: "options" | "help", from: OpenedFrom | null) {
    if (place.value !== "options" && place.value !== "help") before = place.value;
    openedFrom.value = from?.fromOverlay ? from : null;
    place.value = to;
  }
  function back() {
    const from = openedFrom.value;
    if (!from) return;
    go(before);
    backToOverlay(!from.wasVisible);
  }
  /** The window goes away: it opens at home next time, Wealth excepted, which may be reading. */
  function leave() {
    go(place.value === "wealth" ? "wealth" : "home");
  }
  return { place, go, open, back, leave, canGoBack: computed(() => openedFrom.value !== null), goTo: (id: unknown) => { if (isPlace(id)) go(id); } };
}
