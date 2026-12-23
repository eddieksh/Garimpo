import type { ModData } from "./game-data";

/** Works something out of the game's data once, and again when newer data comes: into the same object
 *  (mod-data.ts), which is why its date is looked at too. */
export function once<T>(workOut: (data: ModData) => T): (data: ModData) => T {
  let last: { data: ModData; date: string; result: T } | undefined;
  return (data) => {
    if (last?.data !== data || last.date !== data.generatedAt) last = { data, date: data.generatedAt, result: workOut(data) };
    return last.result;
  };
}
