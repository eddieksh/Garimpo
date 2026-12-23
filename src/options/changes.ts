// What a page changed, and only that: two pages can have the settings open, and each has them as they were when it opened.
// The same rules as `merge` in src-tauri/src/settings/mod.rs: field by field, lists whole, null takes a field out.

export type Changes<T> = T extends readonly unknown[] ? T : T extends object ? { [Field in keyof T]?: Changes<T[Field]> | null } : T;

type Fields = Record<string, unknown>;
const hasFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);

/** As they will be once saved, to show at once. */
export function applyChanges<T>(to: T, changes: Changes<NoInfer<T>>): T {
  const all = new Map(Object.entries(hasFields(to) ? to : {}));
  for (const [name, change] of Object.entries(changes as Fields)) {
    if (change === undefined) continue;
    if (change === null) all.delete(name);
    else all.set(name, hasFields(change) ? applyChanges(all.get(name), change as Changes<unknown>) : change);
  }
  return Object.fromEntries(all) as T;
}

/** One change and then another, in one. */
export function joinChanges<T>(first: Changes<T>, then: Changes<T>): Changes<T> {
  const all = { ...(first as Fields) };
  for (const [name, change] of Object.entries(then as Fields)) {
    if (change !== undefined) all[name] = hasFields(all[name]) && hasFields(change) ? joinChanges(all[name], change) : change;
  }
  return all as Changes<T>;
}

/** What makes `after` of `before`. */
export function changesBetween<T extends object>(before: T, after: T): Changes<T> {
  const [was, is] = [before, after] as Fields[];
  const change = (name: string) => {
    if (is![name] === undefined) return null;
    return hasFields(was![name]) && hasFields(is![name]) ? changesBetween(was![name] as Fields, is![name] as Fields) : is![name];
  };
  const changed = Object.keys({ ...was, ...is }).filter((name) => JSON.stringify(was![name]) !== JSON.stringify(is![name]));
  return Object.fromEntries(changed.map((name) => [name, change(name)])) as Changes<T>;
}
