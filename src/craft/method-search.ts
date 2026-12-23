// The list of methods: what the user looks for, and the families they opened.

import { computed, ref } from "vue";
import { methodName } from "./craft-words";
import { CRAFT_FAMILIES, searchMethods, type CraftFamilyId } from "./methods";
import { byUse, canUse, type Simulator } from "./simulator";

export type MethodSearch = ReturnType<typeof useMethodSearch>;
/** Kept apart from the list: it is still there when the user comes back to it from a method. */
export function useMethodSearch({ methods, statusOf }: Simulator) {
  const words = ref("");
  const onlyUsable = ref(false);
  const opened = ref(new Set<CraftFamilyId>());
  const isSearching = computed(() => !!words.value.trim());

  const found = computed(() =>
    searchMethods(methods, words.value, methodName)
      .map((method) => ({ method, status: statusOf(method) }))
      .filter(({ status }) => !onlyUsable.value || canUse(status)));
  const families = computed(() => CRAFT_FAMILIES.flatMap(({ id, name }) => {
    const members = found.value.filter(({ method }) => method.family === id);
    if (!members.length) return [];
    members.sort((one, other) => byUse(one.status.state, other.status.state));
    return { id, name, members, usable: members.filter(({ status }) => canUse(status)).length, isOpen: isSearching.value || opened.value.has(id) };
  }));
  function flip(id: CraftFamilyId) {
    if (!opened.value.delete(id)) opened.value.add(id);
  }
  return { words, onlyUsable, isSearching, found, families, flip };
}
