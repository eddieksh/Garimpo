// The user's saved crafts, or their searches, as the file on this computer has them.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { onMounted, onUnmounted, shallowRef } from "vue";
import { readEntry, SAVED_VERSION, type SavedAbout, type SavedEntry, type SavedKind } from "./entry";

/** "backup": of its copy, the file being damaged. "lost": there wasn't one either. */
type Source = "saved" | "backup" | "lost";
interface Listed {
  entries: SavedEntry[];
  /** Still in the file, and not to be made sense of. */
  unreadable: number;
  source: Source;
}

/** What of each kind was last saved or opened, and how it was then. The same again is nothing to lose. */
const last = new Map<SavedKind, { id: string; work: string }>();
export const lastOf = (kind: SavedKind) => last.get(kind);
export const isLast = (kind: SavedKind, work: string) => last.get(kind)?.work === work;
export const setLast = (kind: SavedKind, id: string, work: string) => void last.set(kind, { id, work });

export function useSavedList(kind: SavedKind, complain: (error: unknown) => void) {
  const listed = shallowRef<Listed>({ entries: [], unreadable: 0, source: "saved" });
  async function refresh() {
    try {
      const { entries: raw = [], unreadable = 0, source = "saved" } = (await invoke<Partial<{ entries: unknown[]; unreadable: number; source: Source }> | null>("saved_list", { kind })) ?? {};
      const entries = raw.map(readEntry).filter((entry) => entry !== undefined);
      listed.value = { entries: entries.sort((a, b) => b.saved - a.saved), unreadable: unreadable + raw.length - entries.length, source };
    } catch (error) {
      complain(error);
    }
  }

  // Another window can change it, and so can an import.
  let unfollow: (() => void) | undefined;
  let gone = false;
  onMounted(() => {
    refresh();
    listen("saved-changed", refresh).then((stop) => { if (gone) stop(); else unfollow = stop; }, () => {});
  });
  onUnmounted(() => {
    gone = true;
    unfollow?.();
  });

  return {
    listed,
    async put(id: string, name: string, about: SavedAbout, data: unknown) {
      const entry: SavedEntry = { id, kind, name, saved: Date.now(), version: SAVED_VERSION, about, data };
      await invoke("saved_put", { entry });
      await refresh();
    },
    async rename(id: string, name: string) {
      await invoke("saved_rename", { id, name });
      await refresh();
    },
    async remove(id: string) {
      await invoke("saved_delete", { id });
      if (last.get(kind)?.id === id) last.delete(kind);
      await refresh();
    },
    /** The list has only what is seen of each. */
    whole: async (id: string) => readEntry(await invoke("saved_get", { id })),
  };
}
