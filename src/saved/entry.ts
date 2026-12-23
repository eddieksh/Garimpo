// A craft or a search the user saved. src-tauri/src/library.rs keeps them in saved.json. The file may be damaged, or of
// another version of Garimpo, so nothing in it is taken for granted: what can still be read is used, and what can't is told.

/** Tells src/i18n/i18n-sources.test.ts that this text goes through t(). */
const say = (text: string) => text;

export const SAVED_VERSION = 1;
export type SavedKind = "craft" | "trade";
export interface Material { name: string; count: number }
/** For the list, which doesn't open each. */
export interface SavedAbout {
  label: string;
  steps?: number;
  /** Of all the steps: what they cost changes with the market. */
  materials?: Material[];
}
export interface SavedEntry {
  id: string;
  kind: SavedKind;
  name: string;
  /** In ms. */
  saved: number;
  version: number;
  about: SavedAbout;
  data?: unknown;
}
/** For t(). */
export interface Problem {
  text: string;
  vars?: Record<string, string | number>;
}

// ---- Reading anything

export type Fields = Record<string, unknown>;
export const is = {
  text: (value: unknown): value is string => typeof value === "string",
  number: (value: unknown): value is number => Number.isFinite(value),
  boolean: (value: unknown): value is boolean => typeof value === "boolean",
  fields: (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value),
  texts: (value: unknown): value is string[] => Array.isArray(value) && value.every(is.text),
};
export const fieldsOf = (value: unknown): Fields => (is.fields(value) ? value : {});
export const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
export const textsOf = (value: unknown) => listOf(value).filter(is.text);
/** Those of the named fields that are what they should be. */
export const pick = <T>(from: Fields, right: (value: unknown) => value is T, ...names: string[]): Record<string, T> =>
  Object.fromEntries(names.flatMap((name) => { const value = from[name]; return right(value) ? [[name, value]] : []; }));
export const materialsOf = (value: unknown): Material[] =>
  listOf(value).map(fieldsOf).flatMap(({ name, count }) => (is.text(name) && is.number(count) ? [{ name, count }] : []));

/** As the file will have it. */
export const asSaved = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

/** Undefined: it isn't even in the list. One with nothing right but its name is, to be deleted. */
export function readEntry(value: unknown): SavedEntry | undefined {
  const entry = fieldsOf(value);
  const { id, kind, name, saved, version } = entry;
  if (!is.text(id) || !is.text(name) || (kind !== "craft" && kind !== "trade")) return undefined;
  const about = fieldsOf(entry.about);
  return {
    id, kind, name,
    saved: is.number(saved) ? saved : 0,
    version: is.number(version) ? version : SAVED_VERSION,
    about: {
      label: is.text(about.label) ? about.label : "",
      ...pick(about, is.number, "steps"),
      ...(Array.isArray(about.materials) && { materials: materialsOf(about.materials) }),
    },
    ...("data" in entry && { data: entry.data }),
  };
}

/** What is said when an entry is opened, each thing once. */
export class Problems {
  readonly all: Problem[] = [];
  constructor(version: unknown) {
    this.add(is.number(version) && version > SAVED_VERSION, say("Saved by a newer Garimpo: what this version doesn't know is left out."));
  }
  /** `about`: nothing is said of none. */
  add(about: boolean | number | string[], text: string, vars?: Problem["vars"]) {
    if (Array.isArray(about) ? !about.length : !about) return;
    const problem: Problem = Array.isArray(about) ? { text, vars: { names: [...new Set(about)].join(", ") } } : { text, ...(vars && { vars }) };
    if (!this.all.some((said) => JSON.stringify(said) === JSON.stringify(problem))) this.all.push(problem);
  }
}
