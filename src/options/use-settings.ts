// The settings on a page: as they are, whoever changes them, and with what the user does there shown before it is saved.

import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { onMounted, onUnmounted, ref, shallowRef } from "vue";
import { applyChanges, changesBetween, joinChanges, type Changes } from "./changes";
import { getSettings, saveSettings, type MapCheck, type Settings } from "./settings";

const say = (text: string) => text;
const NOT_SAVED = say("Settings could not be saved. Please try again.");
/** While something is dragged: a save for each stretch of it is enough. */
export const DRAGGED = 60;

export function useSettings() {
  const settings = shallowRef<Settings>();
  const error = ref("");
  /** Shown, and not saved yet: all of them, and those a save has under way. */
  let waiting: Changes<Settings> = {}, sent: Changes<Settings> = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** One save at a time, in order. */
  let last: Promise<void> = Promise.resolve();
  let stop: UnlistenFn | undefined;

  /** As they are saved, with what isn't yet: nothing jumps back under the user's hand. */
  const show = (saved: Settings) => { settings.value = applyChanges(applyChanges(saved, sent), waiting); };
  onMounted(async () => {
    stop = await listen<Settings>("settings-changed", ({ payload }) => show(payload));
    show(await getSettings());
  });
  onUnmounted(() => {
    stop?.();
    if (timer !== undefined) void send();
  });

  function send(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    last = last.then(async () => {
      if (!Object.keys(waiting).length) return; // They went with the save before.
      sent = waiting;
      waiting = {};
      try {
        const saved = await saveSettings(sent);
        sent = {};
        error.value = "";
        show(saved);
      } catch {
        sent = {};
        error.value = NOT_SAVED;
        await getSettings().then(show, () => {});
      }
    });
    return last;
  }
  function save(changes: Changes<Settings>, after = 0): Promise<void> | void {
    if (settings.value) settings.value = applyChanges(settings.value, changes);
    waiting = joinChanges(waiting, changes);
    if (!after) return send();
    timer ??= setTimeout(send, after);
  }
  /** The marks and rules of the builds, of which only what changed is sent. */
  const saveBuilds = (next: MapCheck) => save({ mapCheck: changesBetween(settings.value!.mapCheck, next) });
  return { settings, error, save, saveBuilds };
}
