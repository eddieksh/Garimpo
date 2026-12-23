// What a page was left with (a search, a list open), for when it opens again, be it after a restart. On this computer only.

import { ref, watch, type Ref } from "vue";

const KEY = "garimpo.optionsPlace";
type Kept = string | boolean;

function read(): Record<string, unknown> {
  try {
    return { ...JSON.parse(localStorage.getItem(KEY)!).view };
  } catch {
    // Nothing there, or nothing that can be read.
    return {};
  }
}
const kept = read();

/** `name` is of one place only. A value of another type, from an older version, is as good as none. */
export function remembered(name: string, start: string): Ref<string>;
export function remembered(name: string, start: boolean): Ref<boolean>;
export function remembered(name: string, start: Kept): Ref<Kept> {
  const value = ref(typeof kept[name] === typeof start ? (kept[name] as Kept) : start);
  watch(value, (now) => {
    kept[name] = now;
    try {
      localStorage.setItem(KEY, JSON.stringify({ view: kept }));
    } catch {
      // No room, or no storage: until Garimpo closes, then.
    }
  }, { flush: "sync" });
  return value;
}
