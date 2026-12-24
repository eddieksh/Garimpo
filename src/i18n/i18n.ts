// Garimpo speaks Portuguese and English. The code is written with the English sentence, which is
// also the key of its Portuguese one in pt.ts; "{name}" marks a value.

import { ref } from "vue";
import { PT } from "./pt";

export type Language = "en" | "pt";
export type LanguageSetting = "auto" | Language;
type Values = Record<string, string | number>;

export const language = ref<Language>("en");

/** "auto", or a language an older version had: the one of Windows. */
export function applyLanguage(setting: string | undefined) {
  const known = setting === "en" || setting === "pt";
  language.value = known ? setting : /^pt\b/i.test(navigator.language) ? "pt" : "en";
  document.documentElement.lang = language.value;
}

/** As the user writes numbers: "1.234,5" in Portuguese. For reading only: neither the game nor the trade site takes it. `decimals`: always so many. */
export const writeNumber = (value: number, decimals?: number) => value.toLocaleString(language.value, { minimumFractionDigits: decimals, maximumFractionDigits: decimals ?? 8 });

const fill = (text: string, values: Values) => text.replace(/\{(\w+)\}/g, (hole, name: string) => String(values[name] ?? hole));

/** A key with values, ready to recognise a finished sentence: "3 on sale" is "{n} on sale". */
interface Pattern { key: string; names: string[]; shape: RegExp }
let patterns: Pattern[] | undefined;
function allPatterns(): Pattern[] {
  return (patterns ??= Object.keys(PT).filter((key) => /\{\w+\}/.test(key)).map((key) => {
    const names: string[] = [];
    const shape = key.replace(/[.*+?^$()|[\]\\/]/g, "\\$&").replace(/\{(\w+)\}/g, (_, name: string) => (names.push(name), "(.+?)"));
    return { key, names, shape: new RegExp(`^${shape}$`) };
  }));
}

/** Sentences finished before they get here (an error of the backend, a note joined from parts). */
const finished = new Map<string, string | undefined>();
function translate(sentence: string): string | undefined {
  if (sentence in PT) return PT[sentence];
  if (finished.has(sentence)) return finished.get(sentence);
  let found: string | undefined;
  for (const { key, names, shape } of allPatterns()) {
    const parts = shape.exec(sentence)?.slice(1);
    if (!parts) continue;
    found = fill(PT[key]!, Object.fromEntries(names.map((name, i) => [name, PT[parts[i]!] ?? parts[i]!])));
    break;
  }
  if (finished.size > 2000) finished.clear();
  finished.set(sentence, found);
  return found;
}

/**
 * This text in the language of the interface. With `values`, `english` is a key of pt.ts. Without,
 * it may be a finished text: known whole, or sentence by sentence, or else left in English.
 */
export function t(english: string, values?: Values): string {
  const portuguese = language.value === "pt";
  if (values) return fill((portuguese && PT[english]) || english, values);
  if (!portuguese) return english;
  return translate(english) ?? english.split(/(?<=[.!?])\s+/).map((sentence) => translate(sentence) ?? sentence).join(" ");
}
